import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { defaultLogoFor } from "@/lib/club";

// Serves live DB bytes — never prerender at build (no DB then).
export const dynamic = "force-dynamic";

/** Serve the uploaded club logo, or fall back to the sport's bundled default. */
export async function GET(req: NextRequest) {
  const s = await prisma.clubSettings.findUnique({
    where: { id: "club" },
    select: { logoData: true, logoContentType: true, sport: true },
  });

  if (!s?.logoData || !s.logoContentType) {
    return NextResponse.redirect(new URL(defaultLogoFor(s?.sport ?? "PICKLEBALL"), req.url));
  }

  return new NextResponse(Buffer.from(s.logoData), {
    headers: {
      // Uploads are restricted to raster image types (see settings/actions.ts),
      // so the stored bytes can't carry executable content. nosniff comes from
      // the global headers in next.config.
      "Content-Type": s.logoContentType,
      // Cache-busted by ?v=<logoUpdatedAt> from getBrand(), so cache hard.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
