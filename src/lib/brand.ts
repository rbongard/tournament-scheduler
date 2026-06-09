/**
 * Built-in default branding — used only until a club configures its own name,
 * logo, and palette in Settings (stored in ClubSettings and resolved by
 * getBrand()/getTheme()). A neutral collegiate blue/navy palette that suits most
 * racket-sport clubs; the logo falls back to the sport default (defaultLogoFor).
 */
export const brand = {
  clubName: "Racket Club",
  location: "",
  logoSrc: "/brand/default-pickleball.svg",
  colors: {
    royal: "#284784", // primary — ring blue, used for actions/links
    royalDark: "#1F3A6E", // hover/active
    navy: "#1E1854", // dark surfaces, headings
    navyDark: "#15103C",
    ink: "#0B0B14", // near-black text
    gold: "#C2A14E", // complementary accent
    goldDark: "#A8893B",
    mist: "#B9BACD", // muted slate from the mark
  },
} as const;

export type Brand = typeof brand;
