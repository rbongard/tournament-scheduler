/**
 * Timezone conversion helpers (no external dependency). Tournament times are
 * stored as UTC instants but entered/displayed as wall-clock time in the club's
 * configured IANA timezone (e.g. "America/Toronto"), independent of where the
 * server runs. Pure & deterministic given an instant.
 */

/** Milliseconds to add to a UTC instant to get wall-clock time in `tz`. */
export function tzOffsetMs(instant: number, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = dtf.formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const hour = get("hour") === 24 ? 0 : get("hour");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    hour,
    get("minute"),
    get("second"),
  );
  return asUtc - instant;
}

/**
 * Interpret a naive `datetime-local` string ("YYYY-MM-DDTHH:mm") as wall-clock
 * time in `tz` and return the corresponding UTC instant. Handles DST via one
 * offset refinement.
 */
export function zonedToUtc(local: string, tz: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error(`Invalid datetime-local: "${local}"`);
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let utc = guess - tzOffsetMs(guess, tz);
  const off2 = tzOffsetMs(utc, tz);
  if (guess - off2 !== utc) utc = guess - off2; // refine near DST transitions
  return new Date(utc);
}

/** Format a UTC Date as a `datetime-local` value in `tz` (for input prefills). */
export function utcToZonedInput(date: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** Human-friendly display of an instant in `tz`. */
export function formatInZone(
  date: Date,
  tz: string,
  opts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
): string {
  return new Intl.DateTimeFormat(undefined, { timeZone: tz, ...opts }).format(date);
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** A curated short list for the settings picker (any valid IANA zone is accepted). */
export const COMMON_TIMEZONES = [
  "America/Toronto",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Edmonton",
  "America/Vancouver",
  "America/Los_Angeles",
  "America/Halifax",
  "America/St_Johns",
  "America/Phoenix",
  "Europe/London",
  "Europe/Paris",
  "Australia/Sydney",
  "UTC",
];
