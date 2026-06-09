/**
 * Public-facing label for a member, shown to OTHER members (rosters, schedules,
 * standings, stats): their chosen display name, else their real name, else email.
 * Admin-facing surfaces (the members list) show the real `name` instead.
 */
export function playerLabel(u: {
  displayName?: string | null;
  name?: string | null;
  email?: string | null;
}): string {
  return u.displayName?.trim() || u.name?.trim() || u.email || "Unknown";
}

/** Normalize a display name for case-insensitive uniqueness checks. */
export function normalizeDisplayName(value: string): string {
  return value.trim();
}
