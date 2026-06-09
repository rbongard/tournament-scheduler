import type { Metadata } from "next";
import { getBrand, getTheme, themeStyle } from "@/lib/club";
import { clubFontHref } from "@/lib/fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return {
    title: `${brand.clubName} — Tournament Scheduler`,
    description: `Schedule, run, and score tournaments at ${brand.clubName}.`,
    icons: { icon: brand.logoSrc },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [theme, brand] = await Promise.all([getTheme(), getBrand()]);
  const fontHref = clubFontHref(brand.clubNameFont);
  // Load the club-name web font via @import inside the theme <style> rather than a
  // React-managed <link rel="stylesheet"> — the latter is a hoistable resource
  // that mismatches on hydration (causing a client re-render). dangerouslySetInnerHTML
  // is compared as an opaque string, so server and client always agree.
  const headCss = (fontHref ? `@import url('${fontHref}');\n` : "") + themeStyle(theme);
  return (
    // suppressHydrationWarning: browser extensions (Grammarly, password managers,
    // dark-mode, etc.) commonly inject attributes on <html>/<body> before React
    // hydrates. This only suppresses attribute mismatches on these two elements.
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: headCss }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
