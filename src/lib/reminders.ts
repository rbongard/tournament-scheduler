import { prisma } from "@/lib/prisma";
import { scheduleJob } from "@/lib/jobs/scheduler";
import { sendRegistrationEmail, type TournamentLike } from "@/lib/tournaments";
import { subtractOffset, isValidOffset } from "@/domain/time/offset";

const REMINDER_JOB = "reminder.send";
const LIVE_STATUSES = ["OPEN", "FULL", "LOCKED", "IN_PROGRESS"];

/**
 * (Re)schedule reminder jobs for a tournament from its template's cadence
 * (DESIGN.md §5.4). Called on publish. Past offsets are skipped; existing
 * pending reminder jobs for this tournament are cancelled first to avoid dupes.
 */
export async function scheduleReminders(tournamentId: string): Promise<void> {
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: { select: { reminderCadence: true } } },
  });

  await prisma.scheduledJob.updateMany({
    where: {
      type: REMINDER_JOB,
      status: "pending",
      payload: { path: ["tournamentId"], equals: tournamentId },
    },
    data: { status: "cancelled" },
  });

  const cadence = Array.isArray(t.template.reminderCadence)
    ? (t.template.reminderCadence as { offset?: string }[])
    : [];
  const now = new Date();

  for (const entry of cadence) {
    const offset = entry?.offset;
    if (!offset || !isValidOffset(offset)) continue;
    const runAt = subtractOffset(t.startsAt, offset);
    if (runAt <= now) continue; // already passed
    await scheduleJob(REMINDER_JOB, runAt, { tournamentId, offset });
  }
}

/** Job handler: send a reminder to all confirmed players. */
export async function sendReminder(
  tournamentId: string,
  offset: string,
): Promise<void> {
  const t = await prisma.tournament.findUnique({ where: { id: tournamentId } });
  if (!t || !LIVE_STATUSES.includes(t.status)) return;

  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    select: { userId: true },
  });

  for (const r of confirmed) {
    // REMINDER is gated by each user's notification preferences.
    await sendRegistrationEmail(r.userId, t as TournamentLike, "REMINDER");
  }
  void offset; // offset identifies which reminder fired (for future per-offset copy)
}
