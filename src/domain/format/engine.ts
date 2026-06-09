/**
 * Format Engine — pure, deterministic schedule generation (DESIGN.md §6).
 * Turns a host-ordered roster into rounds of matches using the canonical
 * rotation (see rotations.ts). No DB, no I/O. Exhaustively unit-tested.
 *
 * Determinism note: identical input (same ordered players, courts, cycles)
 * always yields the identical schedule. "Regenerating" only changes the output
 * when the roster or the player order changes — which is why the host controls
 * the order.
 */

import { buildRotation, buildSinglesRotation, type CycleRound } from "./rotations";

export type FormatType =
  | "INDIVIDUAL_ROUND_ROBIN"
  | "FIXED_PARTNER_ROUND_ROBIN"
  | "SINGLES_ROUND_ROBIN";

/** Minimum confirmed players the format needs to generate a schedule. */
export function formatMinPlayers(formatType: FormatType): number {
  return formatType === "SINGLES_ROUND_ROBIN" ? 2 : 4;
}

export interface FormatConfig {
  formatType: FormatType;
  /** Times each player partners every other player. 1 = short tournament. */
  partnerCycles: number;
  /** Concurrent courts available. */
  courtCount: number;
}

export interface ScheduleMatch {
  court: number;
  teamA: string[]; // player ids
  teamB: string[];
  sittingOut: string[]; // byes for the round (attached to the round's first match)
}

export interface ScheduleRound {
  roundNumber: number;
  matches: ScheduleMatch[];
}

/**
 * Generate the full schedule. Players are given in seed order (seat 0 = the
 * first player), which drives the rotation: who rests first and who partners
 * whom. Teams are assigned to courts up to `courtCount`; any players who don't
 * fit a court that round join the byes.
 */
export function generateSchedule(
  config: FormatConfig,
  players: { id: string }[],
): ScheduleRound[] {
  if (config.partnerCycles < 1) throw new Error("partnerCycles must be >= 1");

  if (config.formatType === "FIXED_PARTNER_ROUND_ROBIN") {
    return generateFixedPartner(config, players);
  }

  const singles = config.formatType === "SINGLES_ROUND_ROBIN";
  if (players.length < formatMinPlayers(config.formatType)) {
    throw new Error(
      singles
        ? "Need at least 2 players to generate a singles schedule"
        : "Need at least 4 players to generate a doubles schedule",
    );
  }

  const base = singles
    ? buildSinglesRotation(players.length)
    : buildRotation(players.length);
  const seat = (i: number) => players[i].id;
  const rounds: ScheduleRound[] = [];

  for (let cycle = 0; cycle < config.partnerCycles; cycle++) {
    for (const cr of base) {
      rounds.push(
        singles
          ? toSinglesRound(cr, rounds.length + 1, config.courtCount, seat)
          : toScheduleRound(cr, rounds.length + 1, config.courtCount, seat),
      );
    }
  }
  return rounds;
}

/**
 * Fixed-partner doubles: partners are FIXED (set by seed order — players pair up
 * adjacently: seats 0+1, 2+3, …), and the teams play a round robin against each
 * other (each team vs every other team, 2v2). Needs an even number of players
 * (≥4). Cycles repeat the whole team round robin.
 */
function generateFixedPartner(
  config: FormatConfig,
  players: { id: string }[],
): ScheduleRound[] {
  const n = players.length;
  if (n < 4 || n % 2 !== 0) {
    throw new Error("Fixed-partner doubles needs an even number of players (at least 4).");
  }
  const teamCount = n / 2;
  // team(t) = the two players in seed positions 2t and 2t+1.
  const team = (t: number) => [players[2 * t].id, players[2 * t + 1].id];

  const base = buildSinglesRotation(teamCount); // round robin over team indices
  const rounds: ScheduleRound[] = [];
  for (let cycle = 0; cycle < config.partnerCycles; cycle++) {
    for (const cr of base) {
      rounds.push(toFixedPartnerRound(cr, rounds.length + 1, config.courtCount, team));
    }
  }
  return rounds;
}

/** Each rotation pair is a team-vs-team (2v2) match on one court. */
function toFixedPartnerRound(
  cr: CycleRound,
  roundNumber: number,
  courtCount: number,
  team: (t: number) => string[],
): ScheduleRound {
  const sitting: string[] = cr.sittingOut.flatMap(team);
  const matches: ScheduleMatch[] = [];

  let i = 0;
  for (; i < cr.teams.length && matches.length < courtCount; i++) {
    matches.push({
      court: matches.length + 1,
      teamA: team(cr.teams[i][0]),
      teamB: team(cr.teams[i][1]),
      sittingOut: [],
    });
  }
  for (; i < cr.teams.length; i++) {
    sitting.push(...team(cr.teams[i][0]), ...team(cr.teams[i][1]));
  }

  if (matches.length > 0) matches[0].sittingOut = sitting;
  return { roundNumber, matches };
}

/**
 * Singles: each rotation pair is its own 1v1 match (one court each). Pairs that
 * don't get a court this round — and any rotation bye — sit out.
 */
function toSinglesRound(
  cr: CycleRound,
  roundNumber: number,
  courtCount: number,
  seat: (i: number) => string,
): ScheduleRound {
  const sitting = cr.sittingOut.map(seat);
  const matches: ScheduleMatch[] = [];

  let i = 0;
  for (; i < cr.teams.length && matches.length < courtCount; i++) {
    matches.push({
      court: matches.length + 1,
      teamA: [seat(cr.teams[i][0])],
      teamB: [seat(cr.teams[i][1])],
      sittingOut: [],
    });
  }
  for (; i < cr.teams.length; i++) sitting.push(...cr.teams[i].map(seat));

  if (matches.length > 0) matches[0].sittingOut = sitting;
  return { roundNumber, matches };
}

function toScheduleRound(
  cr: CycleRound,
  roundNumber: number,
  courtCount: number,
  seat: (i: number) => string,
): ScheduleRound {
  const sitting = cr.sittingOut.map(seat);
  const matches: ScheduleMatch[] = [];

  const maxTeamsThatPlay = courtCount * 2;
  let i = 0;
  for (; i + 1 < cr.teams.length && i + 1 < maxTeamsThatPlay; i += 2) {
    matches.push({
      court: matches.length + 1,
      teamA: cr.teams[i].map(seat),
      teamB: cr.teams[i + 1].map(seat),
      sittingOut: [],
    });
  }
  // Teams that didn't get a court this round → those players sit out.
  for (; i < cr.teams.length; i++) sitting.push(...cr.teams[i].map(seat));

  if (matches.length > 0) matches[0].sittingOut = sitting;
  return { roundNumber, matches };
}

// ─────────────────────────────────────────────────────────────────────────────
// Invariant validators (used by tests and optional runtime checks).
// ─────────────────────────────────────────────────────────────────────────────

/** Every pair partners exactly once across the rounds. */
export function partnershipsCoverAllPairsOnce(
  rounds: CycleRound[],
  n: number,
): boolean {
  const seen = new Set<string>();
  for (const round of rounds) {
    for (const [a, b] of round.teams) {
      const key = [a, b].sort((x, y) => x - y).join("-");
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return seen.size === (n * (n - 1)) / 2;
}

/** No two consecutive rounds repeat a partnership (teams always change). */
export function teamsAlwaysChange(rounds: CycleRound[]): boolean {
  for (let r = 1; r < rounds.length; r++) {
    const prev = new Set(
      rounds[r - 1].teams.map((t) => [...t].sort((a, b) => a - b).join("-")),
    );
    for (const t of rounds[r].teams) {
      if (prev.has([...t].sort((a, b) => a - b).join("-"))) return false;
    }
  }
  return true;
}

/** Byes are evenly distributed across seats. */
export function byesAreBalanced(rounds: CycleRound[], n: number): boolean {
  const counts = new Array(n).fill(0);
  for (const round of rounds) for (const s of round.sittingOut) counts[s]++;
  return Math.max(...counts) - Math.min(...counts) <= 1;
}

/** For odd counts: seat r sits out in round r (byes rotate in seed order). */
export function byesRotateInOrder(rounds: CycleRound[]): boolean {
  return rounds.every(
    (round, r) => round.sittingOut.length === 1 && round.sittingOut[0] === r,
  );
}
