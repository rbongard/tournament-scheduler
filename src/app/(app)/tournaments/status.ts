import type { TournamentStatus } from "@/domain/tournaments/lifecycle";

export interface DisplayInput {
  status: TournamentStatus;
  startsAt: Date;
  signupOpensAt: Date | null;
  signupClosesAt: Date | null;
}

/**
 * The label/colour to show a user. Unlike the raw lifecycle status, this
 * distinguishes a published-but-not-yet-open tournament ("Scheduled") and one
 * whose signup window has closed ("Signups closed") from one that is actually
 * accepting signups now ("Open for signup").
 */
export function tournamentDisplay(
  t: DisplayInput,
  now: Date = new Date(),
): { label: string; className: string } {
  const gray = "bg-gray-100 text-gray-600";
  const green = "bg-green-100 text-green-700";
  const amber = "bg-amber-100 text-amber-700";
  const royal = "bg-royal/10 text-royal";
  const navy = "bg-navy/10 text-navy";
  const red = "bg-red-100 text-red-700";

  switch (t.status) {
    case "DRAFT":
      return { label: "Draft", className: gray };
    case "CANCELLED":
      return { label: "Cancelled", className: red };
    case "COMPLETED":
      return { label: "Completed", className: navy };
    case "LOCKED":
      return { label: "Roster set", className: royal };
    case "IN_PROGRESS":
      return { label: "In progress", className: royal };
    case "FULL":
      return { label: "Full", className: amber };
    case "OPEN":
    default:
      if (t.startsAt < now) return { label: "Ended", className: gray };
      if (t.signupOpensAt && t.signupOpensAt > now)
        return { label: "Scheduled", className: navy };
      if (t.signupClosesAt && t.signupClosesAt < now)
        return { label: "Signups closed", className: amber };
      return { label: "Open for signup", className: green };
  }
}
