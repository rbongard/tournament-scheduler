import type { EmailType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email/resend";
import {
  RegistrationEmail,
  type RegEmailKind,
} from "@/lib/email/templates/RegistrationEmail";
import {
  reconcileRoster,
  renumberNonConfirmed,
  type Reg,
  type RosterConfig,
} from "@/domain/tournaments/roster";
import { formatInZone } from "@/lib/timezone";
import { getClubTimezone, getEmailBrand } from "@/lib/club";

export interface TournamentLike {
  id: string;
  title: string;
  startsAt: Date;
  venue: string | null;
  capacity: number;
  alternateSlots: number;
}

export function rosterConfig(
  t: { capacity: number; alternateSlots: number },
  waitlistEnabled: boolean,
): RosterConfig {
  return {
    capacity: t.capacity,
    alternateSlots: t.alternateSlots,
    waitlistEnabled,
  };
}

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

export interface PromotionNotice {
  userId: string;
  kind: Extract<RegEmailKind, "PROMOTED_CONFIRMED" | "PROMOTED_ALTERNATE">;
}

/**
 * Re-normalize a tournament's roster inside a transaction and return the set of
 * players who were promoted (for notification). Idempotent.
 */
export async function applyReconcile(
  tx: Prisma.TransactionClient,
  tournamentId: string,
  config: RosterConfig,
): Promise<PromotionNotice[]> {
  const regs = await tx.registration.findMany({ where: { tournamentId } });
  const changes = reconcileRoster(regs.map(toDomainReg), config);
  const byId = new Map(regs.map((r) => [r.id, r]));
  const promotions: PromotionNotice[] = [];

  for (const c of changes) {
    await tx.registration.update({
      where: { id: c.id },
      data: {
        status: c.status,
        alternateIndex: c.alternateIndex,
        waitlistOrder: c.waitlistOrder,
        confirmedAt:
          c.status === "CONFIRMED"
            ? (byId.get(c.id)?.confirmedAt ?? new Date())
            : null,
      },
    });
    if (c.promoted) {
      const userId = byId.get(c.id)?.userId;
      if (userId) {
        promotions.push({
          userId,
          kind:
            c.status === "CONFIRMED"
              ? "PROMOTED_CONFIRMED"
              : "PROMOTED_ALTERNATE",
        });
      }
    }
  }
  return promotions;
}

/**
 * Re-index the alternate/waitlist tiers so indices stay contiguous, WITHOUT
 * moving anyone between tiers. Tier membership is host-controlled (and confirmed
 * vacancies go through the offer escalation) — we never auto-shuffle alternate ↔
 * waitlist, so manual arrangements are durable. Returns [] (no auto-promotions).
 */
export async function applyNonConfirmedReconcile(
  tx: Prisma.TransactionClient,
  tournamentId: string,
): Promise<PromotionNotice[]> {
  const regs = await tx.registration.findMany({ where: { tournamentId } });
  const changes = renumberNonConfirmed(regs.map(toDomainReg));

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
  return [];
}

const EMAIL_TYPE: Record<RegEmailKind, EmailType> = {
  CONFIRMED: "SIGNUP_CONFIRMATION",
  ALTERNATE: "MOVED_TO_ALTERNATE",
  WAITLIST: "MOVED_TO_WAITLIST",
  OFFER: "ALTERNATE_OFFER",
  PROMOTED_CONFIRMED: "PROMOTED_TO_CONFIRMED",
  PROMOTED_ALTERNATE: "MOVED_TO_ALTERNATE",
  WITHDRAWN: "WITHDRAWN",
  REMOVED: "REMOVED_BY_HOST",
  CANCELLED: "TOURNAMENT_CANCELLED",
  LOCKED: "ROSTER_LOCKED",
  REMINDER: "REMINDER",
  RESULTS: "RESULTS_PUBLISHED",
};

/**
 * Which notification preference gates each email. "critical" always sends
 * (confirmations, offers, removals). "roster" / "reminders" are opt-out-able.
 */
const CATEGORY: Record<RegEmailKind, "critical" | "roster" | "reminders"> = {
  CONFIRMED: "critical",
  OFFER: "critical",
  PROMOTED_CONFIRMED: "critical",
  WITHDRAWN: "critical",
  REMOVED: "critical",
  CANCELLED: "critical",
  LOCKED: "critical",
  ALTERNATE: "roster",
  WAITLIST: "roster",
  PROMOTED_ALTERNATE: "roster",
  REMINDER: "reminders",
  RESULTS: "critical",
};

export interface NotificationPrefs {
  roster: boolean;
  reminders: boolean;
}

export function parsePrefs(value: unknown): NotificationPrefs {
  const p = (value ?? {}) as Partial<NotificationPrefs>;
  return { roster: p.roster !== false, reminders: p.reminders !== false };
}

/** Display an instant in the club timezone. Pass the club tz from getClubTimezone(). */
export function whenText(d: Date, tz: string): string {
  return formatInZone(d, tz, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function tournamentUrl(id: string): string {
  const base = env.AUTH_URL ?? "http://localhost:3000";
  return new URL(`/tournaments/${id}`, base).toString();
}

/** Email a single registrant about a roster event. */
export async function sendRegistrationEmail(
  userId: string,
  tournament: TournamentLike,
  kind: RegEmailKind,
  note?: string | null,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true, notificationPrefs: true },
  });
  if (!user?.email) return;

  // Respect opt-outs for non-critical categories.
  const category = CATEGORY[kind];
  if (category !== "critical") {
    const prefs = parsePrefs(user.notificationPrefs);
    if (!prefs[category]) return;
  }

  const [tz, emailBrand] = await Promise.all([getClubTimezone(), getEmailBrand()]);
  await sendEmail({
    to: user.email,
    subject: subjectFor(kind, tournament.title),
    react: RegistrationEmail({
      kind,
      tournamentTitle: tournament.title,
      whenText: whenText(tournament.startsAt, tz),
      venue: tournament.venue,
      url: tournamentUrl(tournament.id),
      clubName: emailBrand.clubName,
      clubNameFontStack: emailBrand.clubNameFontStack,
      logoUrl: emailBrand.logoUrl,
      emoji: emailBrand.emoji,
      note,
    }),
    type: EMAIL_TYPE[kind],
    userId,
    tournamentId: tournament.id,
  });
}

function subjectFor(kind: RegEmailKind, title: string): string {
  const prefix: Record<RegEmailKind, string> = {
    CONFIRMED: "Confirmed",
    ALTERNATE: "Alternate",
    WAITLIST: "Waitlisted",
    OFFER: "Spot available",
    PROMOTED_CONFIRMED: "You're confirmed",
    PROMOTED_ALTERNATE: "Moved up",
    WITHDRAWN: "Withdrawn",
    REMOVED: "Roster change",
    CANCELLED: "Cancelled",
    LOCKED: "You're set",
    REMINDER: "Reminder",
    RESULTS: "Results",
  };
  return `${prefix[kind]} — ${title}`;
}
