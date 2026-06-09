import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import {
  computeStandings,
  type PlayedMatch,
  type TieBreaker,
} from "@/domain/scoring/standings";

/**
 * Scoring service (DESIGN.md §9). Bridges the pure Scoring Engine to the DB:
 * builds standings from entered match scores + the template's scoring config,
 * resolves names, gates who may enter scores, and snapshots final standings.
 */

export interface StandingRow {
  rank: number;
  userId: string;
  name: string;
  played: number;
  wins: number;
  losses: number;
  points: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
}

export interface StandingsView {
  rows: StandingRow[];
  matchesTotal: number;
  matchesScored: number;
}

/** Who may enter scores: admins, an assigned (co-)host, or a designated scorekeeper. */
export async function canScore(
  user: { id: string; roles: Role[] },
  tournamentId: string,
): Promise<boolean> {
  if (user.roles.includes("ADMIN")) return true;
  const [host, sk] = await Promise.all([
    prisma.tournamentHost.findUnique({
      where: { tournamentId_userId: { tournamentId, userId: user.id } },
    }),
    prisma.tournamentScorekeeper.findUnique({
      where: { tournamentId_userId: { tournamentId, userId: user.id } },
    }),
  ]);
  return Boolean(host || sk);
}

async function loadForStandings(tournamentId: string) {
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { template: true },
  });
  const matches = await prisma.match.findMany({
    where: { round: { tournamentId } },
  });
  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    select: { userId: true },
  });
  return { t, matches, participantIds: confirmed.map((r) => r.userId) };
}

/** Compute live standings from whatever scores have been entered so far. */
export async function getStandings(
  tournamentId: string,
): Promise<StandingsView> {
  const { t, matches, participantIds } = await loadForStandings(tournamentId);

  const played: PlayedMatch[] = matches
    .filter((m) => m.scoreA != null && m.scoreB != null)
    .map((m) => ({
      teamA: m.teamAPlayerIds,
      teamB: m.teamBPlayerIds,
      scoreA: m.scoreA as number,
      scoreB: m.scoreB as number,
    }));

  const standings = computeStandings(
    {
      pointsPerWin: t.template.pointsPerWin,
      pointsPerLoss: t.template.pointsPerLoss,
      tieBreakers: t.template.tieBreakers as TieBreaker[],
    },
    played,
    participantIds,
  );

  const users = await prisma.user.findMany({
    where: { id: { in: participantIds } },
    select: { id: true, name: true, displayName: true, email: true },
  });
  const name = new Map(users.map((u) => [u.id, playerLabel(u)]));

  const rows: StandingRow[] = standings.map((s) => ({
    rank: s.rank,
    userId: s.playerId,
    name: name.get(s.playerId) ?? "Unknown",
    played: s.wins + s.losses,
    wins: s.wins,
    losses: s.losses,
    points: s.points,
    pointsFor: s.pointsFor,
    pointsAgainst: s.pointsAgainst,
    pointDiff: s.pointDiff,
  }));

  return {
    rows,
    matchesTotal: matches.length,
    matchesScored: played.length,
  };
}

/** Persist final standings as StandingSnapshot rows (idempotent: replaces). */
export async function finalizeStandings(tournamentId: string): Promise<void> {
  const view = await getStandings(tournamentId);
  await prisma.$transaction([
    prisma.standingSnapshot.deleteMany({ where: { tournamentId } }),
    prisma.standingSnapshot.createMany({
      data: view.rows.map((r) => ({
        tournamentId,
        userId: r.userId,
        points: r.points,
        wins: r.wins,
        losses: r.losses,
        pointsFor: r.pointsFor,
        pointsAgainst: r.pointsAgainst,
        rank: r.rank,
      })),
    }),
  ]);
}
