import { z } from "zod";
import { isValidOffset } from "@/domain/time/offset";

/**
 * Validation for tournament templates (DESIGN.md §5). Used by the template CRUD
 * server actions. Pure schema + helpers — no DB.
 */

const offset = z
  .string()
  .trim()
  .refine(isValidOffset, "Use a duration like 24h, 14d, or 30m");

export const FORMAT_TYPES = [
  "INDIVIDUAL_ROUND_ROBIN",
  "FIXED_PARTNER_ROUND_ROBIN",
  "SINGLES_ROUND_ROBIN",
] as const;

export const SCORING_TYPES = ["RALLY", "SIDE_OUT"] as const;

export const TIE_BREAKERS = ["HEAD_TO_HEAD", "POINT_DIFF", "POINTS_FOR"] as const;

export const templateInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    formatType: z.enum(FORMAT_TYPES),
    partnerCycles: z.coerce.number().int().min(1).max(10),
    minPlayers: z.coerce.number().int().min(2).max(64),
    maxPlayers: z.coerce.number().int().min(2).max(64),
    courtCount: z.coerce.number().int().min(1).max(20),
    alternateSlots: z.coerce.number().int().min(0).max(5),
    waitlistEnabled: z.coerce.boolean(),
    alt2DelayMinutes: z.coerce.number().int().min(0).max(1440),
    offerExpiryMinutes: z.coerce.number().int().min(5).max(1440),
    gameTo: z.coerce.number().int().min(1).max(21),
    winBy: z.coerce.number().int().min(1).max(5),
    scoringType: z.enum(SCORING_TYPES),
    pointsPerWin: z.coerce.number().int().min(0).max(10),
    pointsPerLoss: z.coerce.number().int().min(0).max(10),
    tieBreakers: z.array(z.enum(TIE_BREAKERS)).min(1),
    reminderOffsets: z.array(offset).max(6),
    signupOpensOffset: offset,
    signupClosesOffset: offset,
    selfWithdrawDeadline: offset,
  })
  .refine((v) => v.maxPlayers >= v.minPlayers, {
    message: "Max players must be ≥ min players",
    path: ["maxPlayers"],
  })
  .refine(
    (v) => v.formatType === "SINGLES_ROUND_ROBIN" || v.minPlayers >= 4,
    { message: "Doubles formats need at least 4 players", path: ["minPlayers"] },
  );

export type TemplateInput = z.infer<typeof templateInputSchema>;

/**
 * Capacity = confirmed playing slots. For the individual mixer this is the max
 * player count; capacity + alternateSlots is the total roster a tournament from
 * this template can hold.
 */
export function deriveCapacity(input: Pick<TemplateInput, "maxPlayers">): number {
  return input.maxPlayers;
}

export const TEMPLATE_DEFAULTS: TemplateInput = {
  name: "",
  formatType: "INDIVIDUAL_ROUND_ROBIN",
  partnerCycles: 1,
  minPlayers: 4,
  maxPlayers: 5,
  courtCount: 1,
  alternateSlots: 1,
  waitlistEnabled: true,
  alt2DelayMinutes: 60,
  offerExpiryMinutes: 60,
  gameTo: 11,
  winBy: 2,
  scoringType: "RALLY",
  pointsPerWin: 2,
  pointsPerLoss: 0,
  tieBreakers: ["HEAD_TO_HEAD", "POINT_DIFF", "POINTS_FOR"],
  reminderOffsets: ["24h", "6h"],
  signupOpensOffset: "14d",
  signupClosesOffset: "12h",
  selfWithdrawDeadline: "6h",
};
