import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import { generateSchedule } from "@/domain/format/engine";

/**
 * Schedule persistence (DESIGN.md §6, §10). Runs the pure Format Engine on the
 * confirmed roster and materializes Round/Match rows. Regenerating clears any
 * existing rounds first (Match cascades on Round delete).
 */
export async function generateAndSaveSchedule(
  tournamentId: string,
): Promise<number> {
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: true },
  });
  // Host-controlled seed order drives the rotation (who rests first, who
  // partners whom); unseeded players fall back to signup order.
  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    orderBy: [
      { seed: { sort: "asc", nulls: "last" } },
      { confirmedAt: "asc" },
      { signedUpAt: "asc" },
    ],
    select: { userId: true },
  });

  const rounds = generateSchedule(
    {
      formatType: t.template.formatType,
      partnerCycles: t.template.partnerCycles,
      courtCount: t.courtCount,
    },
    confirmed.map((r) => ({ id: r.userId })),
  );

  await prisma.$transaction(async (tx) => {
    await tx.round.deleteMany({ where: { tournamentId } });
    for (const r of rounds) {
      await tx.round.create({
        data: {
          tournamentId,
          roundNumber: r.roundNumber,
          matches: {
            create: r.matches.map((m) => ({
              court: m.court,
              teamAPlayerIds: m.teamA,
              teamBPlayerIds: m.teamB,
              sittingOutIds: m.sittingOut,
            })),
          },
        },
      });
    }
  });

  return rounds.length;
}

export async function clearSchedule(tournamentId: string): Promise<void> {
  await prisma.round.deleteMany({ where: { tournamentId } });
}

/**
 * If a tournament was auto-unlocked by a vacancy (needsRelock) and the confirmed
 * roster is full again, regenerate the schedule and re-lock it.
 */
export async function maybeRelock(tournamentId: string): Promise<void> {
  const t = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: { status: true, capacity: true, needsRelock: true },
  });
  if (!t?.needsRelock) return;
  const confirmed = await prisma.registration.count({
    where: { tournamentId, status: "CONFIRMED" },
  });
  if (confirmed < t.capacity) return;
  await generateAndSaveSchedule(tournamentId);
  await prisma.tournament.update({
    where: { id: tournamentId },
    data: { status: "LOCKED", lockedAt: new Date(), needsRelock: false },
  });
}

export interface ScheduleMatchView {
  id: string;
  court: number;
  teamA: string[];
  teamB: string[];
  sittingOut: string[];
  scoreA: number | null;
  scoreB: number | null;
}
export interface ScheduleRoundView {
  id: string;
  roundNumber: number;
  matches: ScheduleMatchView[];
}

/** Load the saved schedule with player ids resolved to display names. */
export async function getScheduleView(
  tournamentId: string,
): Promise<ScheduleRoundView[]> {
  const rounds = await prisma.round.findMany({
    where: { tournamentId },
    orderBy: { roundNumber: "asc" },
    include: { matches: { orderBy: { court: "asc" } } },
  });
  if (rounds.length === 0) return [];

  const ids = new Set<string>();
  for (const r of rounds)
    for (const m of r.matches)
      [...m.teamAPlayerIds, ...m.teamBPlayerIds, ...m.sittingOutIds].forEach((i) =>
        ids.add(i),
      );

  const users = await prisma.user.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, name: true, displayName: true, email: true },
  });
  const name = new Map(users.map((u) => [u.id, playerLabel(u)]));
  const names = (arr: string[]) => arr.map((i) => name.get(i) ?? "Unknown");

  return rounds.map((r) => ({
    id: r.id,
    roundNumber: r.roundNumber,
    matches: r.matches.map((m) => ({
      id: m.id,
      court: m.court,
      teamA: names(m.teamAPlayerIds),
      teamB: names(m.teamBPlayerIds),
      sittingOut: names(m.sittingOutIds),
      scoreA: m.scoreA,
      scoreB: m.scoreB,
    })),
  }));
}
