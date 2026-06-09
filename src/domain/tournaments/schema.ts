import { z } from "zod";
import { subtractOffset } from "@/domain/time/offset";

/** Input for creating a tournament (or a recurring series) — DESIGN.md §4, §5.5. */
export const tournamentInputSchema = z.object({
  templateId: z.string().min(1, "Pick a template"),
  groupId: z.string().min(1, "Pick a group"),
  title: z.string().trim().min(1, "Title is required").max(120),
  // datetime-local string, e.g. "2026-07-01T18:00"
  startsAt: z
    .string()
    .min(1, "Date & time is required")
    .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date/time"),
  venue: z.string().trim().max(160).optional().or(z.literal("")),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  courtCount: z.coerce.number().int().min(1).max(20),
  frequency: z.enum(["NONE", "WEEKLY", "BIWEEKLY", "MONTHLY"]).default("NONE"),
  occurrences: z.coerce.number().int().min(1).max(52).default(1),
});

export type TournamentInput = z.infer<typeof tournamentInputSchema>;

const dateField = z
  .string()
  .min(1, "Required")
  .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date/time");

/**
 * Editing an existing tournament. Lets the host adjust the schedule and, when
 * provided, set the signup window directly (otherwise it is re-derived from the
 * template offsets relative to the new start time).
 */
export const tournamentEditSchema = z.object({
  groupId: z.string().min(1, "Pick a group"),
  title: z.string().trim().min(1, "Title is required").max(120),
  startsAt: dateField,
  venue: z.string().trim().max(160).optional().or(z.literal("")),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  courtCount: z.coerce.number().int().min(1).max(20),
  signupOpensAt: dateField.optional().or(z.literal("")),
  signupClosesAt: dateField.optional().or(z.literal("")),
});

export type TournamentEditInput = z.infer<typeof tournamentEditSchema>;

export interface SignupWindowOffsets {
  signupOpensOffset: string;
  signupClosesOffset: string;
}

/** Derive concrete signup open/close datetimes from a template's offsets. */
export function deriveSignupWindow(
  startsAt: Date,
  offsets: SignupWindowOffsets,
): { signupOpensAt: Date; signupClosesAt: Date } {
  return {
    signupOpensAt: subtractOffset(startsAt, offsets.signupOpensOffset),
    signupClosesAt: subtractOffset(startsAt, offsets.signupClosesOffset),
  };
}

/** Whether `now` is past the self-withdraw cutoff (must contact a host). */
export function isPastWithdrawDeadline(
  startsAt: Date,
  selfWithdrawDeadline: string,
  now: Date = new Date(),
): boolean {
  return now > subtractOffset(startsAt, selfWithdrawDeadline);
}
