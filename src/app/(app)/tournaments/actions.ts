"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  requireUser,
  requireHost,
  requireTournamentManager,
  requireSeriesManager,
  canManageTournament,
  canManageGroup,
} from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import {
  tournamentInputSchema,
  tournamentEditSchema,
  deriveSignupWindow,
  isPastWithdrawDeadline,
} from "@/domain/tournaments/schema";
import { assertTransition, canTransition, isSignupOpen } from "@/domain/tournaments/lifecycle";
import { placeNewSignup, type Reg } from "@/domain/tournaments/roster";
import {
  rosterConfig,
  applyNonConfirmedReconcile,
  sendRegistrationEmail,
  type TournamentLike,
} from "@/lib/tournaments";
import { startEscalation, acceptOffer, declineOffer } from "@/lib/escalation";
import { scheduleReminders } from "@/lib/reminders";
import { prisma as db } from "@/lib/prisma";
import { getClubTimezone, getSport } from "@/lib/club";
import { zonedToUtc } from "@/lib/timezone";
import { generateAndSaveSchedule, clearSchedule, maybeRelock } from "@/lib/schedule";
import { formatMinPlayers } from "@/domain/format/engine";
import { writeAudit } from "@/lib/audit";
import { recurrenceDates } from "@/domain/tournaments/recurrence";
import { validateScore } from "@/domain/scoring/validate";
import { canScore, finalizeStandings } from "@/lib/scoring";
import { randomUUID } from "crypto";

/** Count confirmed slots currently held by a live pending alternate offer. */
async function reservedConfirmed(tournamentId: string): Promise<number> {
  return db.alternateOffer.count({
    where: {
      tournamentId,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
  });
}

export type FormState = { error?: string };

function toDomainReg(r: {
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

// ── Host: create ────────────────────────────────────────────────────────────

export async function createTournament(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const host = await requireHost();
  const parsed = tournamentInputSchema.safeParse({
    templateId: formData.get("templateId"),
    groupId: formData.get("groupId"),
    title: formData.get("title"),
    startsAt: formData.get("startsAt"),
    venue: formData.get("venue") ?? "",
    address: formData.get("address") ?? "",
    courtCount: formData.get("courtCount"),
    frequency: formData.get("frequency") ?? "NONE",
    occurrences: formData.get("occurrences") ?? 1,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const d = parsed.data;
  const template = await prisma.tournamentTemplate.findUnique({
    where: { id: d.templateId },
  });
  if (!template) return { error: "Template not found" };

  // Must own the chosen group, and it must be active.
  if (!(await canManageGroup(host, d.groupId))) {
    return { error: "You don't manage that group." };
  }
  const group = await prisma.group.findUnique({ where: { id: d.groupId } });
  if (!group || group.archived) return { error: "That group is unavailable." };

  const tz = await getClubTimezone();
  const localDates = recurrenceDates(d.startsAt, d.frequency, d.occurrences);
  const seriesId = localDates.length > 1 ? randomUUID() : null;

  const created = await prisma.$transaction(
    localDates.map((local) => {
      const startsAt = zonedToUtc(local, tz);
      const { signupOpensAt, signupClosesAt } = deriveSignupWindow(startsAt, template);
      return prisma.tournament.create({
        data: {
          templateId: template.id,
          groupId: d.groupId,
          title: d.title,
          startsAt,
          venue: d.venue || null,
          address: d.address || null,
          courtCount: d.courtCount,
          status: "DRAFT",
          capacity: template.capacity,
          alternateSlots: template.alternateSlots,
          signupOpensAt,
          signupClosesAt,
          seriesId,
          createdById: host.id,
          hosts: { create: { userId: host.id } },
        },
      });
    }),
  );

  revalidatePath("/tournaments");
  // One instance → straight to it; a series → the list so they see them all.
  redirect(created.length === 1 ? `/tournaments/${created[0].id}` : "/tournaments");
}

// ── Host: edit ───────────────────────────────────────────────────────────────

export async function updateTournament(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  if (!(await canManageTournament(user, id))) {
    return { error: "You don't manage this tournament." };
  }
  const parsed = tournamentEditSchema.safeParse({
    groupId: formData.get("groupId"),
    title: formData.get("title"),
    startsAt: formData.get("startsAt"),
    venue: formData.get("venue") ?? "",
    address: formData.get("address") ?? "",
    courtCount: formData.get("courtCount"),
    signupOpensAt: formData.get("signupOpensAt") ?? "",
    signupClosesAt: formData.get("signupClosesAt") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const d = parsed.data;
  const existing = await prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: { template: true },
  });

  // Changing the group requires owning the new group (and it must be active).
  if (d.groupId !== existing.groupId) {
    if (!(await canManageGroup(user, d.groupId))) {
      return { error: "You don't manage that group." };
    }
    const group = await prisma.group.findUnique({ where: { id: d.groupId } });
    if (!group || group.archived) return { error: "That group is unavailable." };
  }

  const tz = await getClubTimezone();
  const startsAt = zonedToUtc(d.startsAt, tz);
  // Use explicit window if given, else re-derive from the template offsets.
  const derived = deriveSignupWindow(startsAt, existing.template);
  const signupOpensAt = d.signupOpensAt ? zonedToUtc(d.signupOpensAt, tz) : derived.signupOpensAt;
  const signupClosesAt = d.signupClosesAt ? zonedToUtc(d.signupClosesAt, tz) : derived.signupClosesAt;

  await prisma.tournament.update({
    where: { id },
    data: {
      groupId: d.groupId,
      title: d.title,
      startsAt,
      venue: d.venue || null,
      address: d.address || null,
      courtCount: d.courtCount,
      signupOpensAt,
      signupClosesAt,
    },
  });

  // Optionally propagate the shared details (not the per-instance date/window) to
  // future tournaments in the same series.
  if (formData.get("applyToSeries") === "on" && existing.seriesId) {
    await prisma.tournament.updateMany({
      where: {
        seriesId: existing.seriesId,
        startsAt: { gt: existing.startsAt },
        status: { notIn: ["CANCELLED", "COMPLETED"] },
      },
      data: {
        title: d.title,
        venue: d.venue || null,
        address: d.address || null,
        courtCount: d.courtCount,
      },
    });
    revalidatePath("/tournaments");
  }

  // If it's published, reminders may need rescheduling for the new start time.
  if (["OPEN", "FULL"].includes(existing.status)) await scheduleReminders(id);

  revalidatePath(`/tournaments/${id}`);
  redirect(`/tournaments/${id}`);
}

// ── Host: lifecycle ──────────────────────────────────────────────────────────

export async function publishTournament(id: string) {
  const user = await requireTournamentManager(id);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id } });
  assertTransition(t.status, "OPEN");
  await prisma.tournament.update({ where: { id }, data: { status: "OPEN" } });
  await scheduleReminders(id);
  await writeAudit({ actorId: user.id, entity: "Tournament", entityId: id, action: "PUBLISH" });
  revalidatePath(`/tournaments/${id}`);
  revalidatePath("/tournaments");
}

// ── Host: lock / schedule ────────────────────────────────────────────────────

export async function lockTournament(id: string): Promise<FormState> {
  const user = await requireTournamentManager(id);
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: { template: true },
  });
  assertTransition(t.status, "LOCKED");

  const confirmed = await prisma.registration.count({
    where: { tournamentId: id, status: "CONFIRMED" },
  });
  const minNeeded = Math.max(
    formatMinPlayers(t.template.formatType),
    t.template.minPlayers,
  );
  if (confirmed < minNeeded) {
    return { error: `Need at least ${minNeeded} confirmed players to lock (have ${confirmed}).` };
  }

  try {
    await generateAndSaveSchedule(id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not generate the schedule." };
  }

  await prisma.$transaction([
    prisma.tournament.update({
      where: { id },
      data: { status: "LOCKED", lockedAt: new Date() },
    }),
    // No more signups/offers once locked.
    prisma.alternateOffer.updateMany({
      where: { tournamentId: id, status: "PENDING" },
      data: { status: "SUPERSEDED" },
    }),
  ]);

  // Lock is the moment we notify the final confirmed roster — one email each,
  // with the schedule ready. (Host shuffling before this is silent.)
  const confirmedPlayers = await prisma.registration.findMany({
    where: { tournamentId: id, status: "CONFIRMED" },
    select: { userId: true },
  });
  for (const p of confirmedPlayers) {
    await sendRegistrationEmail(p.userId, t as TournamentLike, "LOCKED");
  }

  await writeAudit({
    actorId: user.id,
    entity: "Tournament",
    entityId: id,
    action: "LOCK",
    after: { confirmed: confirmedPlayers.length },
  });
  revalidatePath(`/tournaments/${id}`);
  revalidatePath("/tournaments");
  return {};
}

export async function unlockTournament(id: string) {
  const user = await requireTournamentManager(id);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id } });
  assertTransition(t.status, "OPEN");
  await clearSchedule(id);
  await prisma.tournament.update({
    where: { id },
    data: { status: "OPEN", lockedAt: null },
  });
  await writeAudit({ actorId: user.id, entity: "Tournament", entityId: id, action: "UNLOCK" });
  revalidatePath(`/tournaments/${id}`);
  revalidatePath("/tournaments");
}

/** Cancel a single tournament (no-op if not cancellable). Reused by series cancel. */
async function cancelOneTournament(id: string, reason?: string, actorId?: string) {
  const t = await prisma.tournament.findUnique({ where: { id } });
  if (!t || !canTransition(t.status, "CANCELLED")) return;

  const active = await prisma.registration.findMany({
    where: { tournamentId: id, status: { in: ["CONFIRMED", "ALTERNATE", "WAITLIST"] } },
    select: { userId: true },
  });
  await prisma.$transaction([
    prisma.tournament.update({
      where: { id },
      data: { status: "CANCELLED", cancelReason: reason || null },
    }),
    // Stand down any scheduled work and outstanding offers.
    prisma.scheduledJob.updateMany({
      where: { status: "pending", payload: { path: ["tournamentId"], equals: id } },
      data: { status: "cancelled" },
    }),
    prisma.alternateOffer.updateMany({
      where: { tournamentId: id, status: "PENDING" },
      data: { status: "SUPERSEDED" },
    }),
  ]);
  for (const r of active) {
    await sendRegistrationEmail(r.userId, t as TournamentLike, "CANCELLED", reason);
  }
  await writeAudit({
    actorId: actorId ?? null,
    entity: "Tournament",
    entityId: id,
    action: "CANCEL",
    after: { reason: reason ?? null },
  });
}

export async function cancelTournament(id: string, reason?: string) {
  const user = await requireTournamentManager(id);
  await cancelOneTournament(id, reason, user.id);
  revalidatePath(`/tournaments/${id}`);
  revalidatePath("/tournaments");
}

/**
 * Permanently delete a tournament — allowed ONLY when it is CANCELLED.
 * Completed tournaments hold scores and must never be deleted (archive later).
 * Cascades registrations/offers/rounds/matches/standings; detaches email logs.
 */
export async function deleteTournament(id: string) {
  const user = await requireTournamentManager(id);
  const t = await prisma.tournament.findUnique({
    where: { id },
    select: { status: true, title: true, imported: true },
  });
  if (!t) return;
  // Cancelled tournaments and admin-entered imports are deletable; real completed
  // events with scores are never deleted.
  if (t.status !== "CANCELLED" && !t.imported) {
    throw new Error("Only cancelled or imported tournaments can be deleted.");
  }
  await prisma.scheduledJob.deleteMany({
    where: { payload: { path: ["tournamentId"], equals: id } },
  });
  // Audit before the row (and its cascade) disappears.
  await writeAudit({
    actorId: user.id,
    entity: "Tournament",
    entityId: id,
    action: "DELETE",
    before: { title: t.title },
  });
  await prisma.tournament.delete({ where: { id } });
  revalidatePath("/tournaments");
}

// ── Host: series-level actions (recurring tournaments) ───────────────────────

/** Publish every still-draft tournament in a series. */
export async function publishSeries(seriesId: string) {
  await requireSeriesManager(seriesId);
  const drafts = await prisma.tournament.findMany({
    where: { seriesId, status: "DRAFT" },
    select: { id: true },
  });
  for (const t of drafts) {
    await prisma.tournament.update({ where: { id: t.id }, data: { status: "OPEN" } });
    await scheduleReminders(t.id);
  }
  revalidatePath("/tournaments");
}

/** Cancel the remaining (upcoming, not-yet-finished) tournaments in a series. */
export async function cancelSeries(seriesId: string, reason?: string) {
  await requireSeriesManager(seriesId);
  const remaining = await prisma.tournament.findMany({
    where: {
      seriesId,
      startsAt: { gte: new Date() },
      status: { in: ["DRAFT", "OPEN", "FULL", "LOCKED", "IN_PROGRESS"] },
    },
    select: { id: true },
  });
  for (const t of remaining) await cancelOneTournament(t.id, reason);
  revalidatePath("/tournaments");
}

// ── Scoring (host or designated scorekeeper) ─────────────────────────────────

export async function enterScore(
  matchId: string,
  scoreA: number | null,
  scoreB: number | null,
): Promise<FormState> {
  const user = await requireUser();
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { round: { include: { tournament: { include: { template: true } } } } },
  });
  if (!match) return { error: "Match not found." };
  const t = match.round.tournament;
  if (!(await canScore(user, t.id))) {
    return { error: "You don't have permission to enter scores." };
  }
  if (t.status !== "LOCKED" && t.status !== "IN_PROGRESS") {
    return { error: "Scores can only be entered after the roster is locked." };
  }

  // Clearing a score.
  if (scoreA == null || scoreB == null) {
    await prisma.match.update({
      where: { id: matchId },
      data: { scoreA: null, scoreB: null, status: "SCHEDULED" },
    });
    revalidatePath(`/tournaments/${t.id}`);
    return {};
  }

  const check = validateScore(scoreA, scoreB, {
    gameTo: t.template.gameTo,
    winBy: t.template.winBy,
    setMode: (await getSport()) === "TENNIS",
  });
  if (!check.valid) return { error: check.error };

  await prisma.match.update({
    where: { id: matchId },
    data: { scoreA, scoreB, status: "COMPLETED" },
  });
  // First score entered moves the tournament into play.
  if (t.status === "LOCKED") {
    await prisma.tournament.update({ where: { id: t.id }, data: { status: "IN_PROGRESS" } });
  }
  await writeAudit({
    actorId: user.id,
    entity: "Match",
    entityId: matchId,
    action: "SCORE",
    before: { scoreA: match.scoreA, scoreB: match.scoreB },
    after: { scoreA, scoreB },
  });
  revalidatePath(`/tournaments/${t.id}`);
  return {};
}

export async function completeTournament(id: string): Promise<FormState> {
  const user = await requireTournamentManager(id);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id } });
  if (t.status !== "IN_PROGRESS" && t.status !== "LOCKED") {
    return { error: "Lock and score the tournament first." };
  }
  const unscored = await prisma.match.count({
    where: { round: { tournamentId: id }, scoreA: null },
  });
  if (unscored > 0) {
    return { error: `Enter all scores first (${unscored} match(es) left).` };
  }

  await finalizeStandings(id);
  await prisma.tournament.update({
    where: { id },
    data: { status: "COMPLETED", completedAt: new Date() },
  });

  const confirmed = await prisma.registration.findMany({
    where: { tournamentId: id, status: "CONFIRMED" },
    select: { userId: true },
  });
  for (const r of confirmed) {
    await sendRegistrationEmail(r.userId, t as TournamentLike, "RESULTS");
  }
  await writeAudit({ actorId: user.id, entity: "Tournament", entityId: id, action: "COMPLETE" });
  revalidatePath(`/tournaments/${id}`);
  revalidatePath("/tournaments");
  return {};
}

export async function addCoHost(tournamentId: string, userId: string) {
  await requireTournamentManager(tournamentId);
  await prisma.tournamentHost.upsert({
    where: { tournamentId_userId: { tournamentId, userId } },
    update: {},
    create: { tournamentId, userId },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

export async function removeCoHost(tournamentId: string, userId: string) {
  await requireTournamentManager(tournamentId);
  const hostCount = await prisma.tournamentHost.count({ where: { tournamentId } });
  if (hostCount <= 1) {
    throw new Error("A tournament must keep at least one host.");
  }
  await prisma.tournamentHost.deleteMany({ where: { tournamentId, userId } });
  revalidatePath(`/tournaments/${tournamentId}`);
}

export async function addScorekeeper(tournamentId: string, userId: string) {
  await requireTournamentManager(tournamentId);
  await prisma.tournamentScorekeeper.upsert({
    where: { tournamentId_userId: { tournamentId, userId } },
    update: {},
    create: { tournamentId, userId },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

export async function removeScorekeeper(tournamentId: string, userId: string) {
  await requireTournamentManager(tournamentId);
  await prisma.tournamentScorekeeper.deleteMany({
    where: { tournamentId, userId },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

// ── Player: signup / withdraw ────────────────────────────────────────────────

export async function signUp(tournamentId: string) {
  const user = await requireUser();
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { waitlistEnabled: true } } },
  });
  if (!isSignupOpen(t)) {
    return { error: "Signup is not open for this tournament." };
  }

  const existing = await prisma.registration.findUnique({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
  });
  if (existing && ["CONFIRMED", "ALTERNATE", "WAITLIST"].includes(existing.status)) {
    return { error: "You're already signed up." };
  }

  const config = rosterConfig(t, t.template.waitlistEnabled);
  const regs = await prisma.registration.findMany({ where: { tournamentId } });
  const reserved = await reservedConfirmed(tournamentId);
  const slot = placeNewSignup(regs.map(toDomainReg), config, reserved);
  if (!slot) return { error: "This tournament is full." };

  await prisma.registration.upsert({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
    create: {
      tournamentId,
      userId: user.id,
      status: slot.status,
      alternateIndex: slot.alternateIndex,
      waitlistOrder: slot.waitlistOrder,
      confirmedAt: slot.status === "CONFIRMED" ? new Date() : null,
      signedUpAt: new Date(),
    },
    update: {
      status: slot.status,
      alternateIndex: slot.alternateIndex,
      waitlistOrder: slot.waitlistOrder,
      confirmedAt: slot.status === "CONFIRMED" ? new Date() : null,
      leftAt: null,
      signedUpAt: new Date(),
    },
  });

  await sendRegistrationEmail(user.id, t as TournamentLike, slot.status);
  if (slot.status === "CONFIRMED") await maybeRelock(tournamentId);
  revalidatePath(`/tournaments/${tournamentId}`);
  return {};
}

export async function withdraw(tournamentId: string) {
  const user = await requireUser();
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { waitlistEnabled: true, selfWithdrawDeadline: true } } },
  });

  const reg = await prisma.registration.findUnique({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
  });
  if (!reg || !["CONFIRMED", "ALTERNATE", "WAITLIST"].includes(reg.status)) {
    return { error: "You're not signed up." };
  }
  if (t.status !== "OPEN" && t.status !== "FULL") {
    return {
      error: "The roster is locked — please contact a host to make changes.",
    };
  }
  if (
    reg.status === "CONFIRMED" &&
    isPastWithdrawDeadline(t.startsAt, t.template.selfWithdrawDeadline)
  ) {
    return {
      error:
        "It's too close to start time to withdraw yourself — please contact a host.",
    };
  }

  const wasConfirmed = reg.status === "CONFIRMED";
  const promotions = await prisma.$transaction(async (tx) => {
    await tx.registration.update({
      where: { id: reg.id },
      data: { status: "WITHDRAWN", leftAt: new Date(), alternateIndex: null, waitlistOrder: null },
    });
    return applyNonConfirmedReconcile(tx, tournamentId);
  });

  await sendRegistrationEmail(user.id, t as TournamentLike, "WITHDRAWN");
  for (const p of promotions) {
    await sendRegistrationEmail(p.userId, t as TournamentLike, p.kind);
  }
  // A freed confirmed spot is offered to the next alternate (timed escalation).
  if (wasConfirmed) await startEscalation(tournamentId);
  revalidatePath(`/tournaments/${tournamentId}`);
  return {};
}

// ── Host: roster management ──────────────────────────────────────────────────

export async function hostRemovePlayer(tournamentId: string, userId: string) {
  const actor = await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { waitlistEnabled: true } } },
  });
  // Never alter the roster of a finished or cancelled tournament.
  if (t.status === "COMPLETED" || t.status === "CANCELLED") return;

  const reg = await prisma.registration.findUnique({
    where: { tournamentId_userId: { tournamentId, userId } },
  });
  if (!reg) return;

  const wasConfirmed = reg.status === "CONFIRMED";
  const promotions = await prisma.$transaction(async (tx) => {
    await tx.registration.update({
      where: { id: reg.id },
      data: { status: "REMOVED", leftAt: new Date(), alternateIndex: null, waitlistOrder: null },
    });
    return applyNonConfirmedReconcile(tx, tournamentId);
  });

  await sendRegistrationEmail(userId, t as TournamentLike, "REMOVED");
  for (const p of promotions) {
    await sendRegistrationEmail(p.userId, t as TournamentLike, p.kind);
  }
  if (wasConfirmed) {
    // A confirmed player leaving a locked tournament invalidates the schedule:
    // auto-unlock + clear it; it re-locks/regenerates once the spot is refilled.
    if (t.status === "LOCKED") {
      await clearSchedule(tournamentId);
      await prisma.tournament.update({
        where: { id: tournamentId },
        data: { status: "OPEN", lockedAt: null, needsRelock: true },
      });
    }
    await startEscalation(tournamentId);
  }
  await writeAudit({
    actorId: actor.id,
    entity: "Registration",
    entityId: `${tournamentId}:${userId}`,
    action: "REMOVE_PLAYER",
    before: { status: reg.status },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

// ── Player: alternate offers ─────────────────────────────────────────────────

export async function acceptMyOffer(offerId: string) {
  const user = await requireUser();
  const offer = await prisma.alternateOffer.findUnique({
    where: { id: offerId },
    select: { tournamentId: true },
  });
  const result = await acceptOffer(offerId, user.id);
  if (offer) revalidatePath(`/tournaments/${offer.tournamentId}`);
  return result;
}

export async function declineMyOffer(offerId: string) {
  const user = await requireUser();
  const offer = await prisma.alternateOffer.findUnique({
    where: { id: offerId },
    select: { tournamentId: true },
  });
  await declineOffer(offerId, user.id);
  if (offer) revalidatePath(`/tournaments/${offer.tournamentId}`);
  return {};
}

/**
 * Host: move a confirmed player up/down in the seed order that drives the
 * rotation (who rests first, who partners whom). Reseeds all confirmed players
 * sequentially; regenerates the schedule if the roster is already locked.
 */
export async function reorderPlayer(
  tournamentId: string,
  userId: string,
  direction: "up" | "down",
) {
  await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } });
  if (!["OPEN", "FULL", "LOCKED"].includes(t.status)) return;

  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    orderBy: [
      { seed: { sort: "asc", nulls: "last" } },
      { confirmedAt: "asc" },
      { signedUpAt: "asc" },
    ],
    select: { id: true, userId: true },
  });

  const idx = confirmed.findIndex((r) => r.userId === userId);
  const swap = direction === "up" ? idx - 1 : idx + 1;
  if (idx === -1 || swap < 0 || swap >= confirmed.length) return;
  [confirmed[idx], confirmed[swap]] = [confirmed[swap], confirmed[idx]];

  await prisma.$transaction(
    confirmed.map((r, i) =>
      prisma.registration.update({ where: { id: r.id }, data: { seed: i } }),
    ),
  );
  if (t.status === "LOCKED") await generateAndSaveSchedule(tournamentId);
  revalidatePath(`/tournaments/${tournamentId}`);
}

/**
 * Host: set the confirmed seed order to an explicit list (used by drag-to-reorder).
 * Regenerates the schedule if the tournament is already locked.
 */
export async function setConfirmedOrder(
  tournamentId: string,
  orderedUserIds: string[],
) {
  await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } });
  if (!["OPEN", "FULL", "LOCKED"].includes(t.status)) return;

  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    select: { id: true, userId: true },
  });
  const byUser = new Map(confirmed.map((r) => [r.userId, r.id]));

  let seed = 0;
  const updates = [];
  for (const uid of orderedUserIds) {
    const id = byUser.get(uid);
    if (id) updates.push(prisma.registration.update({ where: { id }, data: { seed: seed++ } }));
  }
  // Any confirmed not in the supplied order keep their relative position at the end.
  for (const r of confirmed) {
    if (!orderedUserIds.includes(r.userId)) {
      updates.push(prisma.registration.update({ where: { id: r.id }, data: { seed: seed++ } }));
    }
  }
  await prisma.$transaction(updates);
  if (t.status === "LOCKED") await generateAndSaveSchedule(tournamentId);
  revalidatePath(`/tournaments/${tournamentId}`);
}

/**
 * Host: persist an explicit roster arrangement (used by the drag-and-drop board).
 * Each tier is set exactly as given — no seniority reshuffle — so manual moves
 * and within-tier ordering stick. Tier changes notify the player; a locked
 * schedule is regenerated (still full) or unlocked (now short) as needed.
 */
export async function setRosterArrangement(
  tournamentId: string,
  arrangement: { confirmed: string[]; alternate: string[]; waitlist: string[] },
): Promise<FormState> {
  await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } });
  if (arrangement.confirmed.length > t.capacity) {
    return { error: `Confirmed can hold at most ${t.capacity}.` };
  }

  const ids = [...arrangement.confirmed, ...arrangement.alternate, ...arrangement.waitlist];
  const regs = await prisma.registration.findMany({
    where: { tournamentId, userId: { in: ids } },
  });
  const byUser = new Map(regs.map((r) => [r.userId, r]));
  const now = new Date();

  const currentConfirmed = regs
    .filter((r) => r.status === "CONFIRMED")
    .sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0))
    .map((r) => r.userId);
  const confirmedChanged =
    JSON.stringify(currentConfirmed) !== JSON.stringify(arrangement.confirmed);

  // Host shuffling does NOT email players — they're notified once at lock.
  const updates: ReturnType<typeof prisma.registration.update>[] = [];

  arrangement.confirmed.forEach((uid, i) => {
    const r = byUser.get(uid);
    if (!r) return;
    if (r.status !== "CONFIRMED" || r.seed !== i) {
      updates.push(
        prisma.registration.update({
          where: { id: r.id },
          data: {
            status: "CONFIRMED",
            seed: i,
            confirmedAt: r.confirmedAt ?? now,
            alternateIndex: null,
            waitlistOrder: null,
            leftAt: null,
          },
        }),
      );
    }
  });
  arrangement.alternate.forEach((uid, i) => {
    const r = byUser.get(uid);
    if (!r) return;
    if (r.status !== "ALTERNATE" || r.alternateIndex !== i + 1) {
      updates.push(
        prisma.registration.update({
          where: { id: r.id },
          data: {
            status: "ALTERNATE",
            alternateIndex: i + 1,
            seed: null,
            confirmedAt: null,
            waitlistOrder: null,
            leftAt: null,
          },
        }),
      );
    }
  });
  arrangement.waitlist.forEach((uid, i) => {
    const r = byUser.get(uid);
    if (!r) return;
    if (r.status !== "WAITLIST" || r.waitlistOrder !== i + 1) {
      updates.push(
        prisma.registration.update({
          where: { id: r.id },
          data: {
            status: "WAITLIST",
            waitlistOrder: i + 1,
            seed: null,
            confirmedAt: null,
            alternateIndex: null,
            leftAt: null,
          },
        }),
      );
    }
  });

  if (updates.length === 0) return {}; // nothing actually moved
  await prisma.$transaction(updates);

  // Keep a locked schedule consistent with confirmed-roster changes.
  if (t.status === "LOCKED" && confirmedChanged) {
    if (arrangement.confirmed.length < t.capacity) {
      await clearSchedule(tournamentId);
      await prisma.tournament.update({
        where: { id: tournamentId },
        data: { status: "OPEN", lockedAt: null, needsRelock: true },
      });
    } else {
      await generateAndSaveSchedule(tournamentId);
    }
  } else if (t.status !== "LOCKED") {
    await maybeRelock(tournamentId);
  }

  revalidatePath(`/tournaments/${tournamentId}`);
  return {};
}

/**
 * Host: directly move a player between tiers (confirmed / alternate / waitlist) —
 * a manual override of the automatic alternate flow.
 */
export async function hostMovePlayer(
  tournamentId: string,
  userId: string,
  target: "CONFIRMED" | "ALTERNATE" | "WAITLIST",
): Promise<FormState> {
  const actor = await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { waitlistEnabled: true } } },
  });
  const reg = await prisma.registration.findUnique({
    where: { tournamentId_userId: { tournamentId, userId } },
  });
  if (!reg) return { error: "That player isn't on the roster." };

  if (target === "CONFIRMED" && reg.status !== "CONFIRMED") {
    const confirmed = await prisma.registration.count({
      where: { tournamentId, status: "CONFIRMED" },
    });
    if (confirmed >= t.capacity) {
      return { error: "Confirmed is full — move someone out first." };
    }
  }

  const prev = reg.status;
  await prisma.$transaction(async (tx) => {
    await tx.registration.update({
      where: { id: reg.id },
      data: {
        status: target,
        confirmedAt: target === "CONFIRMED" ? (reg.confirmedAt ?? new Date()) : null,
        alternateIndex: null,
        waitlistOrder: null,
        leftAt: null,
      },
    });
    return applyNonConfirmedReconcile(tx, tournamentId);
  });

  // Host moves don't email the player — they're notified once at lock.

  // Keep a locked schedule consistent with roster changes.
  if (t.status === "LOCKED" && prev === "CONFIRMED" && target !== "CONFIRMED") {
    // A confirmed player was demoted → schedule invalid; unlock until refilled.
    await clearSchedule(tournamentId);
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: "OPEN", lockedAt: null, needsRelock: true },
    });
  } else {
    await maybeRelock(tournamentId);
  }
  await writeAudit({
    actorId: actor.id,
    entity: "Registration",
    entityId: `${tournamentId}:${userId}`,
    action: "MOVE_PLAYER",
    before: { status: prev },
    after: { status: target },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
  return {};
}

export async function hostAddPlayer(tournamentId: string, userId: string) {
  const actor = await requireTournamentManager(tournamentId);
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { waitlistEnabled: true } } },
  });

  const config = rosterConfig(t, t.template.waitlistEnabled);
  const regs = await prisma.registration.findMany({ where: { tournamentId } });
  const reserved = await reservedConfirmed(tournamentId);
  const slot = placeNewSignup(regs.map(toDomainReg), config, reserved);
  if (!slot) throw new Error("Roster is full.");

  await prisma.registration.upsert({
    where: { tournamentId_userId: { tournamentId, userId } },
    create: {
      tournamentId,
      userId,
      status: slot.status,
      alternateIndex: slot.alternateIndex,
      waitlistOrder: slot.waitlistOrder,
      confirmedAt: slot.status === "CONFIRMED" ? new Date() : null,
      createdByHost: true,
    },
    update: {
      status: slot.status,
      alternateIndex: slot.alternateIndex,
      waitlistOrder: slot.waitlistOrder,
      confirmedAt: slot.status === "CONFIRMED" ? new Date() : null,
      leftAt: null,
      signedUpAt: new Date(),
    },
  });

  await sendRegistrationEmail(userId, t as TournamentLike, slot.status);
  if (slot.status === "CONFIRMED") await maybeRelock(tournamentId);
  await writeAudit({
    actorId: actor.id,
    entity: "Registration",
    entityId: `${tournamentId}:${userId}`,
    action: "ADD_PLAYER",
    after: { status: slot.status },
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}
