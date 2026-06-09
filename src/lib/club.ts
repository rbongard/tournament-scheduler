import type { Sport } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { brand } from "@/lib/brand";
import { env } from "@/lib/env";
import { clubFont } from "@/lib/fonts";

/**
 * Accessors for the singleton club settings (id "club"). A short in-memory cache
 * keeps the common "format a time / show the club name & logo" paths cheap. The
 * heavy logo bytes are NOT cached here — the /api/club/logo route reads them
 * directly. Works in any context (request render, server action, job poller).
 */
export interface ClubInfo {
  timezone: string;
  sport: Sport;
  useSportEmoji: boolean;
  clubName: string | null;
  logoContentType: string | null;
  logoUpdatedAt: Date | null;
  logoSize: number;
  clubNameFont: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
}

const SELECT = {
  timezone: true,
  sport: true,
  useSportEmoji: true,
  clubName: true,
  logoContentType: true,
  logoUpdatedAt: true,
  logoSize: true,
  clubNameFont: true,
  primaryColor: true,
  secondaryColor: true,
  accentColor: true,
} as const;

let cached: { value: ClubInfo; at: number } | null = null;
const TTL_MS = 30_000;

/** Built-in defaults (mirror the ClubSettings schema defaults). Used when the DB
 *  is unreachable — notably the production build's static prerender of /_not-found,
 *  which runs the root layout before any DB exists, and any transient outage. */
const DEFAULT_CLUB: ClubInfo = {
  timezone: "America/Toronto",
  sport: "PICKLEBALL",
  useSportEmoji: true,
  clubName: null,
  logoContentType: null,
  logoUpdatedAt: null,
  logoSize: 56,
  clubNameFont: "default",
  primaryColor: null,
  secondaryColor: null,
  accentColor: null,
};

export async function getClubSettings(): Promise<ClubInfo> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  try {
    const value =
      (await prisma.clubSettings.findUnique({ where: { id: "club" }, select: SELECT })) ??
      (await prisma.clubSettings.create({ data: { id: "club" }, select: SELECT }));
    cached = { value, at: Date.now() };
    return value;
  } catch {
    // DB unreachable — return defaults WITHOUT caching, so it retries next call.
    return DEFAULT_CLUB;
  }
}

export function invalidateClubSettings() {
  cached = null;
}

export async function getClubTimezone(): Promise<string> {
  return (await getClubSettings()).timezone;
}

export async function getClubName(): Promise<string> {
  return (await getClubSettings()).clubName?.trim() || brand.clubName;
}

export async function getSport(): Promise<Sport> {
  return (await getClubSettings()).sport;
}

/** Widely-used emoji per sport (tennis 🎾; pickleball 🥒, the community standard). */
export function sportEmoji(sport: Sport): string {
  return sport === "TENNIS" ? "🎾" : "🥒";
}

/** Default club logo (until a custom one is uploaded), by sport. */
export function defaultLogoFor(sport: Sport): string {
  return sport === "TENNIS"
    ? "/brand/default-tennis.svg"
    : "/brand/default-pickleball.svg";
}

/** Sport-specific wording + self-rating scale (pickleball DUPR vs tennis NTRP). */
export function sportMeta(sport: Sport) {
  if (sport === "TENNIS") {
    return {
      noun: "tennis",
      // NTRP, 1.0–7.0 in 0.5 steps
      skillLevels: [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0],
      skillLabel: "NTRP rating",
      secondaryLabel: "UTR rating",
      secondaryHint: "Optional. Your UTR if you have one.",
      // Scoring: a match is one set; the score is games won, ranked by matches won.
      setScoring: true,
      scoreUnit: "game", // singular: `${scoreUnit} differential`, `${scoreUnit}s scored`
      targetLabel: "Games per set",
      targetHint: "6 for a standard set, 8 for a pro set, 4 for a short set.",
      defaultGameTo: 6,
    } as const;
  }
  return {
    noun: "pickleball",
    skillLevels: [2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0],
    skillLabel: "Skill level",
    secondaryLabel: "DUPR rating",
    secondaryHint: "Optional. Your DUPR rating if you have one.",
    setScoring: false,
    scoreUnit: "point",
    targetLabel: "Game to",
    targetHint: "11 for short, 7 for longer tournaments.",
    defaultGameTo: 11,
  } as const;
}

/**
 * Brand for emails: club name, an ABSOLUTE logo URL (email clients need it), and
 * the sport emoji (empty when the club has turned the emoji off).
 */
export async function getEmailBrand(): Promise<{
  clubName: string;
  logoUrl: string;
  emoji: string;
  clubNameFontStack: string;
}> {
  const s = await getClubSettings();
  const base = env.AUTH_URL ?? "http://localhost:3000";
  const path = s.logoContentType
    ? `/api/club/logo?v=${s.logoUpdatedAt?.getTime() ?? 0}`
    : defaultLogoFor(s.sport);
  return {
    clubName: s.clubName?.trim() || brand.clubName,
    logoUrl: new URL(path, base).toString(),
    emoji: s.useSportEmoji ? sportEmoji(s.sport) : "",
    clubNameFontStack: clubFont(s.clubNameFont).stack,
  };
}

export interface Brand {
  clubName: string;
  location: string;
  logoSrc: string;
  logoSize: number;
  clubNameFont: string;
}

/** Clamp a stored logo size to a sane range (px). */
export function clampLogoSize(size: number): number {
  return Math.min(120, Math.max(32, Math.round(size)));
}

/** Larger "hero" rendering (sign-in / landing / invite) derived from the nav size. */
export function heroLogoSize(size: number): number {
  return Math.min(180, Math.round(clampLogoSize(size) * 1.4));
}

export interface Theme {
  primary: string;
  secondary: string;
  accent: string;
}

/** Resolved theme colors (admin overrides → defaults). */
export async function getTheme(): Promise<Theme> {
  const s = await getClubSettings();
  return {
    primary: validHex(s.primaryColor) ?? brand.colors.royal,
    secondary: validHex(s.secondaryColor) ?? brand.colors.navy,
    accent: validHex(s.accentColor) ?? brand.colors.gold,
  };
}

/** A <style> body that overrides the theme CSS variables (incl. derived dark shades). */
export function themeStyle(theme: Theme): string {
  return `:root{--color-royal:${theme.primary};--color-royal-dark:${darken(
    theme.primary,
  )};--color-navy:${theme.secondary};--color-navy-dark:${darken(
    theme.secondary,
  )};--color-gold:${theme.accent};--color-gold-dark:${darken(theme.accent)};}`;
}

function validHex(value: string | null): string | null {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
}

/** Darken a #rrggbb hex toward black (for hover/active shades). */
function darken(hex: string, factor = 0.82): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Resolved branding for display: club name + logo URL (uploaded or sport default). */
export async function getBrand(): Promise<Brand> {
  const s = await getClubSettings();
  return {
    clubName: s.clubName?.trim() || brand.clubName,
    location: brand.location,
    logoSrc: s.logoContentType
      ? `/api/club/logo?v=${s.logoUpdatedAt?.getTime() ?? 0}`
      : defaultLogoFor(s.sport),
    logoSize: clampLogoSize(s.logoSize),
    clubNameFont: s.clubNameFont,
  };
}
