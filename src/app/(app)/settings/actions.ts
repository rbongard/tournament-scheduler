"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { invalidateClubSettings, clampLogoSize } from "@/lib/club";
import { CLUB_NAME_FONTS } from "@/lib/fonts";
import { isValidTimezone } from "@/lib/timezone";

export type SettingsState = { ok?: boolean; error?: string };

// Raster only — SVG can carry inline scripts (stored XSS if opened directly), so
// uploads are restricted to image formats that can't execute. (The bundled
// default logos are trusted static SVGs and are unaffected.)
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_LOGO_BYTES = 4_000_000; // 4 MB (large square logos compress to a few MB)

/** Admin: update the club's display name and (optionally) upload a new logo. */
export async function updateBranding(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAdmin();

  const clubName = String(formData.get("clubName") ?? "").trim();
  if (clubName.length < 1 || clubName.length > 80) {
    return { error: "Club name must be 1–80 characters." };
  }

  const logoSize = clampLogoSize(Number(formData.get("logoSize") ?? 56) || 56);
  const fontKey = String(formData.get("clubNameFont") ?? "default");
  const clubNameFont = fontKey in CLUB_NAME_FONTS ? fontKey : "default";

  const data: {
    clubName: string;
    logoSize: number;
    clubNameFont: string;
    logoData?: Uint8Array<ArrayBuffer>;
    logoContentType?: string;
    logoUpdatedAt?: Date;
  } = { clubName, logoSize, clubNameFont };

  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (!ALLOWED_LOGO_TYPES.includes(logo.type)) {
      return { error: "Logo must be a PNG, JPEG, WebP, or SVG image." };
    }
    if (logo.size > MAX_LOGO_BYTES) {
      return { error: "Logo must be under 4 MB." };
    }
    const buf: ArrayBuffer = await logo.arrayBuffer();
    data.logoData = new Uint8Array(buf);
    data.logoContentType = logo.type;
    data.logoUpdatedAt = new Date();
  }

  await prisma.clubSettings.upsert({
    where: { id: "club" },
    update: data,
    create: { id: "club", ...data },
  });
  invalidateClubSettings();

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { ok: true };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Admin: set the site's primary / secondary / accent colors. */
export async function updateTheme(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAdmin();
  const primaryColor = String(formData.get("primaryColor") ?? "");
  const secondaryColor = String(formData.get("secondaryColor") ?? "");
  const accentColor = String(formData.get("accentColor") ?? "");
  if (![primaryColor, secondaryColor, accentColor].every((c) => HEX.test(c))) {
    return { error: "Colors must be valid hex values (e.g. #284784)." };
  }

  await prisma.clubSettings.upsert({
    where: { id: "club" },
    update: { primaryColor, secondaryColor, accentColor },
    create: { id: "club", primaryColor, secondaryColor, accentColor },
  });
  invalidateClubSettings();
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateClubSettings(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAdmin();
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!isValidTimezone(timezone)) {
    return { error: "Please choose a valid timezone." };
  }

  await prisma.clubSettings.upsert({
    where: { id: "club" },
    update: { timezone },
    create: { id: "club", timezone },
  });
  invalidateClubSettings();

  revalidatePath("/settings");
  // Times are displayed everywhere, so refresh the whole app shell.
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Admin: set the club's sport and whether emails carry the sport emoji. */
export async function updateSport(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAdmin();
  const sport = String(formData.get("sport") ?? "PICKLEBALL") === "TENNIS" ? "TENNIS" : "PICKLEBALL";
  const useSportEmoji = formData.get("useSportEmoji") === "on";

  await prisma.clubSettings.upsert({
    where: { id: "club" },
    update: { sport, useSportEmoji },
    create: { id: "club", sport, useSportEmoji },
  });
  invalidateClubSettings();

  revalidatePath("/settings");
  // Sport drives the default logo + rating scale shown across the app.
  revalidatePath("/", "layout");
  return { ok: true };
}
