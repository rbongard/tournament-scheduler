import { prisma } from "@/lib/prisma";
import { scheduleJob } from "@/lib/jobs/scheduler";
import {
  sendRegistrationEmail,
  type TournamentLike,
} from "@/lib/tournaments";
import { renumberNonConfirmed, type Reg } from "@/domain/tournaments/roster";
import { maybeRelock } from "@/lib/schedule";

/**
 * Timed alternate-offer escalation (DESIGN.md §7.2). When a confirmed spot opens
 * we do NOT auto-promote — we offer it to the next alternate, hold it for
 * `offerExpiryMinutes`, then (on decline/expiry) move to the next alternate and
 * finally open it first-come to the waitlist.
 *
 * Model: at most one PENDING alternate offer at a time, plus an optional
 * first-come broadcast to all waitlisters once alternates are exhausted. Players
 * who have already declined/expired in this tournament are not re-offered (v1).
 */

const OFFER_EXPIRE_JOB = "alternate.offer.expire";

function toReg(r: {
  id: string;
  signedUpAt: Date;
  status: Reg["status"];
  alternateIndex: number | null;
  waitlistOrder: number | null;
}): Reg {
  return {
    id: r.id,
    signedUpAt: r.signedUpAt.getTime(),
    status: r.status,
    alternateIndex: r.alternateIndex,
    waitlistOrder: r.waitlistOrder,
  };
}

async function loadTournament(id: string) {
  return prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: {
      template: {
        select: { waitlistEnabled: true, offerExpiryMinutes: true },
      },
    },
  });
}

const LIVE_STATUSES = ["OPEN", "FULL", "LOCKED", "IN_PROGRESS"];

/**
 * Drive the escalation forward: if a confirmed vacancy exists and no offer is
 * currently pending, make the next offer (alternate, else first-come waitlist).
 * Safe to call repeatedly / idempotent.
 */
export async function advanceEscalation(tournamentId: string): Promise<void> {
  const t = await loadTournament(tournamentId);
  if (!LIVE_STATUSES.includes(t.status)) return;

  const now = new Date();
  const offerMs = t.template.offerExpiryMinutes * 60_000;

  const newOffers = await prisma.$transaction(async (tx) => {
    const regs = await tx.registration.findMany({ where: { tournamentId } });
    const offers = await tx.alternateOffer.findMany({ where: { tournamentId } });

    const pending = offers.filter(
      (o) => o.status === "PENDING" && o.expiresAt > now,
    );
    const confirmed = regs.filter((r) => r.status === "CONFIRMED").length;
    const vacancy = t.capacity - confirmed - pending.length;
    if (vacancy <= 0) return [];

    // Registrations that have already had a terminal/active offer → skip.
    const offeredRegIds = new Set(
      offers
        .filter((o) =>
          ["PENDING", "EXPIRED", "DECLINED", "ACCEPTED"].includes(o.status),
        )
        .map((o) => o.registrationId),
    );

    // Next alternate by index.
    const nextAlt = regs
      .filter((r) => r.status === "ALTERNATE" && !offeredRegIds.has(r.id))
      .sort((a, b) => (a.alternateIndex ?? 0) - (b.alternateIndex ?? 0))[0];

    const created: { registrationId: string; userId: string }[] = [];

    if (nextAlt) {
      const offer = await tx.alternateOffer.create({
        data: {
          tournamentId,
          registrationId: nextAlt.id,
          expiresAt: new Date(now.getTime() + offerMs),
          status: "PENDING",
        },
      });
      created.push({ registrationId: nextAlt.id, userId: nextAlt.userId });
      await scheduleJob(OFFER_EXPIRE_JOB, offer.expiresAt, { offerId: offer.id });
    } else {
      // First-come: broadcast an offer to every waitlister not yet offered.
      const waitlisters = regs
        .filter((r) => r.status === "WAITLIST" && !offeredRegIds.has(r.id))
        .sort((a, b) => (a.waitlistOrder ?? 0) - (b.waitlistOrder ?? 0));
      for (const w of waitlisters) {
        const offer = await tx.alternateOffer.create({
          data: {
            tournamentId,
            registrationId: w.id,
            expiresAt: new Date(now.getTime() + offerMs),
            status: "PENDING",
          },
        });
        created.push({ registrationId: w.id, userId: w.userId });
        await scheduleJob(OFFER_EXPIRE_JOB, offer.expiresAt, { offerId: offer.id });
      }
    }
    return created;
  });

  for (const o of newOffers) {
    await sendRegistrationEmail(o.userId, t as TournamentLike, "OFFER");
  }
}

/** Called when a confirmed player leaves — kick off the offer flow. */
export async function startEscalation(tournamentId: string): Promise<void> {
  await advanceEscalation(tournamentId);
}

export interface AcceptResult {
  ok: boolean;
  filled?: boolean;
  error?: string;
}

/** A player accepts their pending offer and takes the confirmed spot. */
export async function acceptOffer(
  offerId: string,
  userId: string,
): Promise<AcceptResult> {
  const t0 = await prisma.alternateOffer.findUnique({
    where: { id: offerId },
    include: { registration: true },
  });
  if (!t0) return { ok: false, error: "Offer not found." };
  if (t0.registration.userId !== userId)
    return { ok: false, error: "This offer isn't yours." };

  const t = await loadTournament(t0.tournamentId);
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const offer = await tx.alternateOffer.findUnique({
      where: { id: offerId },
      include: { registration: true },
    });
    if (!offer || offer.status !== "PENDING" || offer.expiresAt <= now) {
      return { ok: false, error: "This offer has expired." } as AcceptResult;
    }

    const confirmed = await tx.registration.count({
      where: { tournamentId: offer.tournamentId, status: "CONFIRMED" },
    });
    if (confirmed >= t.capacity) {
      await tx.alternateOffer.update({
        where: { id: offerId },
        data: { status: "SUPERSEDED" },
      });
      return { ok: false, filled: true, error: "That spot was just filled." } as AcceptResult;
    }

    // Promote the accepter.
    await tx.registration.update({
      where: { id: offer.registrationId },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        alternateIndex: null,
        waitlistOrder: null,
      },
    });
    await tx.alternateOffer.update({
      where: { id: offerId },
      data: { status: "ACCEPTED" },
    });

    // If now full, supersede any other pending offers (the broadcast case).
    if (confirmed + 1 >= t.capacity) {
      await tx.alternateOffer.updateMany({
        where: { tournamentId: offer.tournamentId, status: "PENDING" },
        data: { status: "SUPERSEDED" },
      });
    }

    // Renumber the alternate/waitlist tiers (the accepter left the alternate
    // tier). We do NOT auto-promote a waitlister into the freed alternate slot —
    // alternate ↔ waitlist is host-controlled.
    const regs = await tx.registration.findMany({
      where: { tournamentId: offer.tournamentId },
    });
    const changes = renumberNonConfirmed(regs.map(toReg));
    for (const c of changes) {
      await tx.registration.update({
        where: { id: c.id },
        data: {
          status: c.status,
          alternateIndex: c.alternateIndex,
          waitlistOrder: c.waitlistOrder,
        },
      });
    }
    return { ok: true } as AcceptResult;
  });

  if (result.ok) {
    await sendRegistrationEmail(userId, t as TournamentLike, "PROMOTED_CONFIRMED");
    // Roster refilled to capacity on an auto-unlocked tournament → relock.
    await maybeRelock(t0.tournamentId);
    // More vacancies? keep going.
    await advanceEscalation(t0.tournamentId);
  }
  return result;
}

/** A player declines their pending offer; escalate immediately. */
export async function declineOffer(
  offerId: string,
  userId: string,
): Promise<void> {
  const offer = await prisma.alternateOffer.findUnique({
    where: { id: offerId },
    include: { registration: true },
  });
  if (!offer || offer.registration.userId !== userId || offer.status !== "PENDING")
    return;
  await prisma.alternateOffer.update({
    where: { id: offerId },
    data: { status: "DECLINED" },
  });
  await advanceEscalation(offer.tournamentId);
}

/** Job handler: an offer's hold time elapsed. */
export async function expireOffer(offerId: string): Promise<void> {
  const offer = await prisma.alternateOffer.findUnique({ where: { id: offerId } });
  if (!offer || offer.status !== "PENDING") return;
  await prisma.alternateOffer.update({
    where: { id: offerId },
    data: { status: "EXPIRED" },
  });
  await advanceEscalation(offer.tournamentId);
}
