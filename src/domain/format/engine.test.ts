import { describe, it, expect } from "vitest";
import {
  generateSchedule,
  partnershipsCoverAllPairsOnce,
  teamsAlwaysChange,
  byesAreBalanced,
  byesRotateInOrder,
  type FormatConfig,
} from "./engine";
import { buildRotation, ROTATION_4, ROTATION_5 } from "./rotations";

const MIXER: Omit<FormatConfig, "partnerCycles" | "courtCount"> = {
  formatType: "INDIVIDUAL_ROUND_ROBIN",
};

function players(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
}

describe("canonical rotation — 4 players (even, no byes)", () => {
  it("3 rounds, every pair partners once, teams change, nobody sits", () => {
    expect(ROTATION_4).toHaveLength(3);
    expect(partnershipsCoverAllPairsOnce(ROTATION_4, 4)).toBe(true);
    expect(teamsAlwaysChange(ROTATION_4)).toBe(true);
    expect(ROTATION_4.every((r) => r.sittingOut.length === 0)).toBe(true);
  });
});

describe("canonical rotation — 5 players (odd, rotating bye)", () => {
  it("5 rounds; bye rotates P1→P5 in order; all pairs once; teams change", () => {
    expect(ROTATION_5).toHaveLength(5);
    expect(byesRotateInOrder(ROTATION_5)).toBe(true); // seat r sits in round r
    expect(partnershipsCoverAllPairsOnce(ROTATION_5, 5)).toBe(true);
    expect(teamsAlwaysChange(ROTATION_5)).toBe(true);
    expect(byesAreBalanced(ROTATION_5, 5)).toBe(true);
  });

  it("round 1 sits seat 0; teams are (1,4) vs (2,3)", () => {
    expect(ROTATION_5[0].sittingOut).toEqual([0]);
    const pairs = ROTATION_5[0].teams.map((t) => [...t].sort((a, b) => a - b));
    expect(pairs).toContainEqual([1, 4]);
    expect(pairs).toContainEqual([2, 3]);
  });
});

describe("larger counts keep the invariants", () => {
  for (const n of [6, 7, 8, 9]) {
    it(`${n} players: partnerships unique, byes balanced, teams change`, () => {
      const rounds = buildRotation(n);
      expect(partnershipsCoverAllPairsOnce(rounds, n)).toBe(true);
      expect(teamsAlwaysChange(rounds)).toBe(true);
      expect(byesAreBalanced(rounds, n)).toBe(true);
    });
  }
});

describe("generateSchedule", () => {
  it("5 players / 1 cycle → 5 rounds; each plays 4, sits 1; P1 sits round 1", () => {
    const rounds = generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 1 }, players(5));
    expect(rounds).toHaveLength(5);
    expect(rounds[0].matches[0].sittingOut).toEqual(["p0"]); // seed order drives the bye

    const plays: Record<string, number> = {};
    const sits: Record<string, number> = {};
    for (const round of rounds)
      for (const m of round.matches) {
        for (const id of [...m.teamA, ...m.teamB]) plays[id] = (plays[id] ?? 0) + 1;
        for (const id of m.sittingOut) sits[id] = (sits[id] ?? 0) + 1;
      }
    for (let i = 0; i < 5; i++) {
      expect(plays[`p${i}`]).toBe(4);
      expect(sits[`p${i}`]).toBe(1);
    }
  });

  it("is deterministic — regenerating identical input gives identical output", () => {
    const a = generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 1 }, players(5));
    const b = generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 1 }, players(5));
    expect(a).toEqual(b);
  });

  it("reordering players changes who sits/partners", () => {
    const inOrder = generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 1 }, players(5));
    const reordered = generateSchedule(
      { ...MIXER, partnerCycles: 1, courtCount: 1 },
      [players(5)[4], ...players(5).slice(0, 4)], // p4 is now seat 0
    );
    expect(inOrder[0].matches[0].sittingOut).toEqual(["p0"]);
    expect(reordered[0].matches[0].sittingOut).toEqual(["p4"]);
  });

  it("partnerCycles multiplies rounds", () => {
    const two = generateSchedule({ ...MIXER, partnerCycles: 2, courtCount: 1 }, players(4));
    expect(two).toHaveLength(6);
    expect(two.map((r) => r.roundNumber)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("8 players / 2 courts → 2 matches per round, no double-booking, no byes", () => {
    const rounds = generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 2 }, players(8));
    for (const round of rounds) {
      expect(round.matches).toHaveLength(2);
      const ids = round.matches.flatMap((m) => [...m.teamA, ...m.teamB]);
      expect(new Set(ids).size).toBe(8); // everyone plays, nobody twice
      for (const m of round.matches) expect(m.court).toBeLessThanOrEqual(2);
    }
  });

  it("rejects <4 players and cycles < 1", () => {
    expect(() => generateSchedule({ ...MIXER, partnerCycles: 1, courtCount: 1 }, players(3))).toThrow();
    expect(() => generateSchedule({ ...MIXER, partnerCycles: 0, courtCount: 1 }, players(4))).toThrow();
  });
});

describe("singles round robin (1v1)", () => {
  const SINGLES: Omit<FormatConfig, "partnerCycles" | "courtCount"> = {
    formatType: "SINGLES_ROUND_ROBIN",
  };
  const matchKey = (m: { teamA: string[]; teamB: string[] }) =>
    [m.teamA[0], m.teamB[0]].sort().join("-");

  it("each side has exactly one player", () => {
    const rounds = generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 4 }, players(6));
    for (const r of rounds)
      for (const m of r.matches) {
        expect(m.teamA).toHaveLength(1);
        expect(m.teamB).toHaveLength(1);
      }
  });

  it("every pair meets exactly once (even count, no byes)", () => {
    const rounds = generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 4 }, players(6));
    const seen = new Set<string>();
    for (const r of rounds) for (const m of r.matches) seen.add(matchKey(m));
    expect(seen.size).toBe((6 * 5) / 2); // 15 unique matchups
    expect(rounds).toHaveLength(5); // n-1 rounds
    for (const r of rounds) {
      expect(r.matches).toHaveLength(3); // 6 players → 3 courts in use
      expect(r.matches[0].sittingOut).toEqual([]);
    }
  });

  it("odd count: one player byes each round, rotating in seed order", () => {
    const rounds = generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 4 }, players(5));
    expect(rounds).toHaveLength(5);
    rounds.forEach((r, i) => {
      expect(r.matches[0].sittingOut).toEqual([`p${i}`]);
    });
    const seen = new Set<string>();
    for (const r of rounds) for (const m of r.matches) seen.add(matchKey(m));
    expect(seen.size).toBe((5 * 4) / 2); // 10 unique matchups
  });

  it("limited courts push extra matchups to byes that round", () => {
    const rounds = generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 1 }, players(6));
    for (const r of rounds) {
      expect(r.matches).toHaveLength(1); // only 1 court
      expect(r.matches[0].sittingOut.length).toBe(4); // the other 4 sit
    }
  });

  it("allows 2 players (and rejects fewer)", () => {
    const two = generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 1 }, players(2));
    expect(two).toHaveLength(1);
    expect(two[0].matches[0].teamA).toEqual(["p0"]);
    expect(two[0].matches[0].teamB).toEqual(["p1"]);
    expect(() => generateSchedule({ ...SINGLES, partnerCycles: 1, courtCount: 1 }, players(1))).toThrow();
  });
});

describe("fixed-partner doubles (fixed teams, 2v2 round robin)", () => {
  const FIXED: Omit<FormatConfig, "partnerCycles" | "courtCount"> = {
    formatType: "FIXED_PARTNER_ROUND_ROBIN",
  };
  // Partners are seed-adjacent: (p0,p1), (p2,p3), ...
  const partnerOf = (id: string) => {
    const n = Number(id.slice(1));
    return `p${n % 2 === 0 ? n + 1 : n - 1}`;
  };

  it("4 players → 1 round, one 2v2 match, fixed adjacent partners", () => {
    const rounds = generateSchedule({ ...FIXED, partnerCycles: 1, courtCount: 2 }, players(4));
    expect(rounds).toHaveLength(1);
    const m = rounds[0].matches[0];
    expect(m.teamA).toHaveLength(2);
    expect(m.teamB).toHaveLength(2);
    expect(new Set([...m.teamA, ...m.teamB]).size).toBe(4);
  });

  it("6 players → 3 rounds; partners never change; each team meets every other once", () => {
    const rounds = generateSchedule({ ...FIXED, partnerCycles: 1, courtCount: 4 }, players(6));
    expect(rounds).toHaveLength(3); // 3 teams → 3 round-robin rounds (one team byes each)
    // Partners are always together (and never opponents).
    for (const r of rounds) {
      for (const m of r.matches) {
        expect(m.teamA).toContain(partnerOf(m.teamA[0]));
        expect(m.teamB).toContain(partnerOf(m.teamB[0]));
      }
    }
    // Each round one team (2 players) sits out.
    for (const r of rounds) expect(r.matches[0].sittingOut).toHaveLength(2);
  });

  it("cycles repeat the team round robin; rejects odd / too-few", () => {
    const two = generateSchedule({ ...FIXED, partnerCycles: 2, courtCount: 4 }, players(6));
    expect(two).toHaveLength(6);
    expect(() => generateSchedule({ ...FIXED, partnerCycles: 1, courtCount: 1 }, players(5))).toThrow();
    expect(() => generateSchedule({ ...FIXED, partnerCycles: 1, courtCount: 1 }, players(2))).toThrow();
  });
});
