/** Standard tournament cancellation reasons (shown in a dropdown). */
export const CANCEL_REASONS = [
  "Inclement weather",
  "Not enough players",
  "Venue unavailable",
  "Court / facility issue",
  "Scheduling conflict",
  "Other",
] as const;

export type CancelReason = (typeof CANCEL_REASONS)[number];
