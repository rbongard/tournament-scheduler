import { describe, it, expect } from "vitest";
import {
  computeStandings,
  type ScoringConfig,
  type PlayedMatch,
} from "./standings";

const config: ScoringConfig = {
  pointsPerWin: 2,
  pointsPerLoss: 0,
  tieBreakers: ["HEAD_TO_HEAD", "POINT_DIFF", "POINTS_FOR"],
};

describe("computeStandings", () => {
  it("tallies wins, points, and differentials", () => {
    const matches: PlayedMatch[] = [
      { teamA: ["a", "b"], teamB: ["c", "d"], scoreA: 11, scoreB: 5 },
      { teamA: ["a", "c"], teamB: ["b", "d"], scoreA: 11, scoreB: 9 },
    ];
    const s = computeStandings(config, matches, ["a", "b", "c", "d"]);
    const a = s.find((x) => x.playerId === "a")!;

    expect(a.wins).toBe(2);
    expect(a.losses).toBe(0);
    expect(a.points).toBe(4);
    expect(a.pointsFor).toBe(22);
    expect(a.pointsAgainst).toBe(14);
    expect(a.pointDiff).toBe(8);
    expect(a.rank).toBe(1);
  });

  it("falls through to point differential when players never met head-to-head", () => {
    // b and c each have one win, on disjoint courts (no head-to-head), so the
    // POINT_DIFF tie-breaker decides — c's bigger margin ranks higher.
    const matches: PlayedMatch[] = [
      { teamA: ["b", "p"], teamB: ["q", "r"], scoreA: 11, scoreB: 9 }, // b wins by 2
      { teamA: ["c", "s"], teamB: ["t", "u"], scoreA: 11, scoreB: 2 }, // c wins by 9
    ];
    const s = computeStandings(config, matches, [
      "b", "c", "p", "q", "r", "s", "t", "u",
    ]);
    const b = s.find((x) => x.playerId === "b")!;
    const c = s.find((x) => x.playerId === "c")!;
    expect(b.points).toBe(c.points); // both 2
    expect(c.pointDiff).toBeGreaterThan(b.pointDiff);
    expect(c.rank).toBeLessThan(b.rank); // better diff ranks higher
  });

  it("head-to-head outranks point differential", () => {
    // b beat c directly but c has a fatter overall differential. Head-to-head
    // is the first tie-breaker, so b still ranks above c.
    const matches: PlayedMatch[] = [
      { teamA: ["b", "z"], teamB: ["c", "w"], scoreA: 11, scoreB: 9 }, // b beats c (b's only win)
      { teamA: ["c", "q"], teamB: ["m", "n"], scoreA: 11, scoreB: 1 }, // c wins big elsewhere
    ];
    const s = computeStandings(config, matches, [
      "b", "c", "z", "w", "q", "m", "n",
    ]);
    const b = s.find((x) => x.playerId === "b")!;
    const c = s.find((x) => x.playerId === "c")!;
    expect(b.points).toBe(c.points); // both 2
    expect(c.pointDiff).toBeGreaterThan(b.pointDiff);
    expect(b.rank).toBeLessThan(c.rank); // head-to-head wins → b ahead
  });

  it("gives tied players the same rank (1,2,2,4 style)", () => {
    // No matches played → everyone identical at zero → all share rank 1.
    const s = computeStandings(config, [], ["a", "b", "c", "d"]);
    expect(s.every((x) => x.rank === 1)).toBe(true);
  });

  it("awards participation points when configured", () => {
    const withLossPoints: ScoringConfig = { ...config, pointsPerLoss: 1 };
    const matches: PlayedMatch[] = [
      { teamA: ["a", "b"], teamB: ["c", "d"], scoreA: 11, scoreB: 7 },
    ];
    const s = computeStandings(withLossPoints, matches, ["a", "b", "c", "d"]);
    expect(s.find((x) => x.playerId === "c")!.points).toBe(1);
  });
});
