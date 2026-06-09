/**
 * Game/set-score validation (pure).
 *
 * Pickleball (default): the winner must reach at least `gameTo` and lead by at
 * least `winBy`, with no tie.
 *
 * Tennis set scoring (`setMode: true`): a "score" is the GAMES won in one set,
 * where `gameTo` is the games-per-set target (6 standard, 8 pro set, 4 short).
 * Tennis sets are validated leniently — the winner just needs to reach the
 * target and be ahead — because real finals (7-6 via tiebreak, 7-5, 8-6, 9-7,
 * 4-3) don't fit a single fixed win-by rule. The scorekeeper enters what they
 * played.
 */

export interface ScoreRules {
  gameTo: number;
  winBy: number;
  setMode?: boolean;
}

export type ScoreResult = { valid: true } | { valid: false; error: string };

export function validateScore(
  a: number,
  b: number,
  rules: ScoreRules,
): ScoreResult {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) {
    return { valid: false, error: "Scores must be whole numbers ≥ 0." };
  }
  const noun = rules.setMode ? "set" : "game";
  if (a === b) {
    return { valid: false, error: `A ${noun} can't end in a tie.` };
  }
  const winner = Math.max(a, b);
  const loser = Math.min(a, b);
  if (winner < rules.gameTo) {
    return { valid: false, error: `Winner must reach ${rules.gameTo}.` };
  }
  // Tennis: any lead is fine (a tiebreak set ends with a 1-game margin).
  if (rules.setMode) return { valid: true };
  if (winner - loser < rules.winBy) {
    return {
      valid: false,
      error: `Winner must lead by at least ${rules.winBy}.`,
    };
  }
  return { valid: true };
}
