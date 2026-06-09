/**
 * Curated fonts for the club-name wordmark. Each maps to a CSS font stack (with
 * a web-safe fallback so emails degrade sensibly) and, for web fonts, the Google
 * Fonts family to load. Keep the list short.
 */
export interface ClubFont {
  label: string;
  stack: string;
  /** Google Fonts `family` query value (omit for system / web-safe fonts). */
  google?: string;
}

export const CLUB_NAME_FONTS: Record<string, ClubFont> = {
  default: { label: "Default (system)", stack: "inherit" },
  cinzel: {
    label: "Cinzel (crest serif — matches a Trajan-style logo)",
    stack: "'Cinzel', Georgia, 'Times New Roman', serif",
    google: "Cinzel:wght@500;600;700",
  },
  playfair: {
    label: "Playfair Display (elegant serif)",
    stack: "'Playfair Display', Georgia, serif",
    google: "Playfair+Display:wght@600;700",
  },
  georgia: {
    label: "Georgia (classic serif)",
    stack: "Georgia, 'Times New Roman', serif",
  },
  montserrat: {
    label: "Montserrat (modern sans)",
    stack: "'Montserrat', system-ui, sans-serif",
    google: "Montserrat:wght@600;700",
  },
  oswald: {
    label: "Oswald (bold condensed)",
    stack: "'Oswald', 'Arial Narrow', sans-serif",
    google: "Oswald:wght@500;600;700",
  },
};

export function clubFont(key: string | null | undefined): ClubFont {
  return CLUB_NAME_FONTS[key ?? "default"] ?? CLUB_NAME_FONTS.default;
}

/** Stylesheet href to load a font's web font (null for system/web-safe). */
export function clubFontHref(key: string | null | undefined): string | null {
  const g = clubFont(key).google;
  return g ? `https://fonts.googleapis.com/css2?family=${g}&display=swap` : null;
}
