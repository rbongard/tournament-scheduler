/**
 * Duration offsets used by templates for reminder cadence and signup windows
 * (e.g. "24h", "14d", "30m", "6h"). Stored as compact strings; parsed to
 * minutes/milliseconds and applied relative to a tournament's start time.
 * Pure & deterministic.
 */

const UNIT_MINUTES: Record<string, number> = {
  m: 1,
  h: 60,
  d: 60 * 24,
  w: 60 * 24 * 7,
};

const OFFSET_RE = /^(\d+)\s*([mhdw])$/i;

export function isValidOffset(value: string): boolean {
  return OFFSET_RE.test(value.trim());
}

/** Parse an offset string to minutes. Throws on invalid input. */
export function offsetToMinutes(value: string): number {
  const m = OFFSET_RE.exec(value.trim());
  if (!m) throw new Error(`Invalid offset: "${value}" (expected e.g. 24h, 14d, 30m)`);
  return parseInt(m[1], 10) * UNIT_MINUTES[m[2].toLowerCase()];
}

export function offsetToMs(value: string): number {
  return offsetToMinutes(value) * 60_000;
}

/** Subtract an offset from a base date (e.g. "6h before start"). */
export function subtractOffset(base: Date, value: string): Date {
  return new Date(base.getTime() - offsetToMs(value));
}

/** Human label for an offset, e.g. "24h" → "1 day before". */
export function offsetLabel(value: string): string {
  const mins = offsetToMinutes(value);
  const days = mins / (60 * 24);
  const hours = mins / 60;
  if (days >= 1 && Number.isInteger(days)) {
    return `${days} day${days === 1 ? "" : "s"} before`;
  }
  if (hours >= 1 && Number.isInteger(hours)) {
    return `${hours} hour${hours === 1 ? "" : "s"} before`;
  }
  return `${mins} minute${mins === 1 ? "" : "s"} before`;
}

/** Sort reminder offsets from earliest (largest) to latest (smallest). */
export function sortOffsetsDesc(values: string[]): string[] {
  return [...values].sort((a, b) => offsetToMinutes(b) - offsetToMinutes(a));
}
