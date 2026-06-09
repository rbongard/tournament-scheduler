import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { registerJobHandlers } from "@/lib/jobs/handlers";
import { processDueJobs } from "@/lib/jobs/scheduler";

/**
 * Manually drain due jobs. Useful for an external cron (instead of the
 * in-process poller) or for tests. Authorized by either:
 *   - the JOBS_SECRET via `x-jobs-secret` / `?secret=`, or
 *   - an authenticated ADMIN session.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.JOBS_SECRET;
  const provided =
    req.headers.get("x-jobs-secret") ??
    req.nextUrl.searchParams.get("secret") ??
    "";

  let authorized = Boolean(secret) && provided === secret;
  if (!authorized) {
    const session = await auth();
    authorized = Boolean(session?.user?.roles.includes("ADMIN"));
  }
  if (!authorized) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  registerJobHandlers();
  const result = await processDueJobs();
  return NextResponse.json({ ok: true, ...result });
}
