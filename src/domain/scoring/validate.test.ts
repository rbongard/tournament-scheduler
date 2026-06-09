import { describe, it, expect } from "vitest";
import { validateScore } from "./validate";

const to11 = { gameTo: 11, winBy: 2 };

describe("validateScore", () => {
  it("accepts standard 11-by-2 finals", () => {
    expect(validateScore(11, 9, to11).valid).toBe(true);
    expect(validateScore(11, 0, to11).valid).toBe(true);
    expect(validateScore(12, 10, to11).valid).toBe(true);
    expect(validateScore(15, 13, to11).valid).toBe(true);
  });

  it("rejects ties", () => {
    expect(validateScore(11, 11, to11).valid).toBe(false);
    expect(validateScore(0, 0, to11).valid).toBe(false);
  });

  it("rejects winner below gameTo", () => {
    expect(validateScore(10, 8, to11).valid).toBe(false);
  });

  it("rejects not winning by enough", () => {
    expect(validateScore(11, 10, to11).valid).toBe(false); // win-by-2 needed
  });

  it("rejects negatives and non-integers", () => {
    expect(validateScore(-1, 5, to11).valid).toBe(false);
    expect(validateScore(11.5, 9, to11).valid).toBe(false);
  });

  it("respects a win-by-1 rule (games to 7)", () => {
    const to7 = { gameTo: 7, winBy: 1 };
    expect(validateScore(7, 6, to7).valid).toBe(true);
    expect(validateScore(7, 7, to7).valid).toBe(false);
    expect(validateScore(6, 4, to7).valid).toBe(false); // below 7
  });
});

describe("validateScore — tennis set mode", () => {
  const setTo6 = { gameTo: 6, winBy: 2, setMode: true };
  const proSet = { gameTo: 8, winBy: 2, setMode: true };
  const shortSet = { gameTo: 4, winBy: 2, setMode: true };

  it("accepts real set finals incl. tiebreak (1-game margin)", () => {
    expect(validateScore(6, 4, setTo6).valid).toBe(true); // standard
    expect(validateScore(7, 5, setTo6).valid).toBe(true);
    expect(validateScore(7, 6, setTo6).valid).toBe(true); // tiebreak — strict mode would reject
    expect(validateScore(4, 6, setTo6).valid).toBe(true); // either side wins
    expect(validateScore(8, 6, proSet).valid).toBe(true);
    expect(validateScore(9, 7, proSet).valid).toBe(true);
    expect(validateScore(4, 2, shortSet).valid).toBe(true);
    expect(validateScore(4, 3, shortSet).valid).toBe(true); // Fast4 tiebreak
  });

  it("rejects ties and sets that didn't reach the target", () => {
    expect(validateScore(6, 6, setTo6).valid).toBe(false); // tie
    expect(validateScore(5, 3, setTo6).valid).toBe(false); // below target
    expect(validateScore(3, 1, shortSet).valid).toBe(false);
  });
});
