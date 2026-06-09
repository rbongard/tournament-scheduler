/**
 * Recurring tournament dates. Given a base `datetime-local` string and a
 * frequency, produce the local datetime string for each occurrence — keeping
 * the same wall-clock time and (for weekly/biweekly) the same day of week. Pure
 * & deterministic; the caller converts each local string to UTC in the club zone
 * (so DST shifts don't move the local time).
 */

export type Recurrence = "NONE" | "WEEKLY" | "BIWEEKLY" | "MONTHLY";

export const RECURRENCE_OPTIONS: { value: Recurrence; label: string }[] = [
  { value: "NONE", label: "One-time" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "BIWEEKLY", label: "Every 2 weeks" },
  { value: "MONTHLY", label: "Monthly" },
];

const MAX_OCCURRENCES = 52;

export function recurrenceDates(
  baseLocal: string,
  recurrence: Recurrence,
  count: number,
): string[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(baseLocal);
  if (!m) throw new Error(`Invalid datetime-local: "${baseLocal}"`);
  const [, y, mo, d, h, mi] = m.map(Number);

  const n =
    recurrence === "NONE"
      ? 1
      : Math.max(1, Math.min(Math.trunc(count), MAX_OCCURRENCES));

  const pad = (x: number) => String(x).padStart(2, "0");
  const out: string[] = [];

  for (let i = 0; i < n; i++) {
    // Calendar arithmetic in UTC to avoid the server timezone interfering.
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (recurrence === "WEEKLY") dt.setUTCDate(dt.getUTCDate() + 7 * i);
    else if (recurrence === "BIWEEKLY") dt.setUTCDate(dt.getUTCDate() + 14 * i);
    else if (recurrence === "MONTHLY") dt.setUTCMonth(dt.getUTCMonth() + i);
    out.push(
      `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
        dt.getUTCDate(),
      )}T${pad(h)}:${pad(mi)}`,
    );
  }
  return out;
}
