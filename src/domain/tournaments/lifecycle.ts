/**
 * Tournament lifecycle state machine (DESIGN.md §4.1). Pure & deterministic.
 *
 * DRAFT → OPEN → (FULL) → LOCKED → IN_PROGRESS → COMPLETED, plus CANCELLED from
 * any pre-completion state. Phase 2 exercises DRAFT/OPEN/CANCELLED; LOCKED and
 * later are wired in Phases 4–5 but the transition table is complete here.
 */

export type TournamentStatus =
  | "DRAFT"
  | "OPEN"
  | "FULL"
  | "LOCKED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export const TRANSITIONS: Record<TournamentStatus, TournamentStatus[]> = {
  DRAFT: ["OPEN", "CANCELLED"],
  OPEN: ["FULL", "LOCKED", "CANCELLED"],
  FULL: ["OPEN", "LOCKED", "CANCELLED"],
  LOCKED: ["OPEN", "IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(
  from: TournamentStatus,
  to: TournamentStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(
  from: TournamentStatus,
  to: TournamentStatus,
): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid transition: ${from} → ${to}`);
  }
}

export interface SignupWindow {
  status: TournamentStatus;
  signupOpensAt?: Date | null;
  signupClosesAt?: Date | null;
}

/** Whether self-signup is currently allowed. */
export function isSignupOpen(t: SignupWindow, now: Date = new Date()): boolean {
  if (t.status !== "OPEN" && t.status !== "FULL") return false;
  if (t.signupOpensAt && now < t.signupOpensAt) return false;
  if (t.signupClosesAt && now > t.signupClosesAt) return false;
  return true;
}

/** Reason signup is unavailable, for user-facing messaging. */
export function signupClosedReason(
  t: SignupWindow,
  now: Date = new Date(),
): string | null {
  if (t.status === "DRAFT") return "Not published yet";
  if (t.status === "CANCELLED") return "Cancelled";
  if (t.status === "LOCKED" || t.status === "IN_PROGRESS")
    return "Roster is locked";
  if (t.status === "COMPLETED") return "Completed";
  if (t.signupOpensAt && now < t.signupOpensAt)
    return `Signup opens ${t.signupOpensAt.toLocaleString()}`;
  if (t.signupClosesAt && now > t.signupClosesAt) return "Signup has closed";
  return null;
}
