/**
 * Next.js instrumentation hook — runs once when the server process starts.
 * Boots the durable job scheduler (handlers + in-process poller) on the Node
 * runtime only. Set DISABLE_SCHEDULER=true to opt out (e.g. when a dedicated
 * worker container or external cron owns job processing).
 */
export async function register() {
  // Error tracking (optional) — runs on both the Node and Edge runtimes.
  if (process.env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV,
      tracesSampleRate: 0.1,
    });
  }

  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Fail fast on production misconfiguration that silently breaks email links.
  if (process.env.NODE_ENV === "production") {
    const problems: string[] = [];
    if (!process.env.AUTH_URL) {
      problems.push("AUTH_URL must be set to the public site URL (used in every email link).");
    }
    const from = process.env.EMAIL_FROM ?? "";
    if (!from || from.includes("resend.dev")) {
      problems.push("EMAIL_FROM must use your verified sending domain (not the resend.dev sandbox).");
    }
    if (problems.length) {
      throw new Error("Invalid production configuration:\n  - " + problems.join("\n  - "));
    }
  }

  // Bootstrap the first admin so a fresh deploy is usable without a manual seed.
  // Idempotent: creates the ADMIN_EMAIL account if missing, never clobbers an
  // existing one. (Migrations have already run via docker-entrypoint.sh.)
  if (process.env.ADMIN_EMAIL) {
    try {
      const { prisma } = await import("@/lib/prisma");
      const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
      await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          name: "Club Admin",
          roles: ["MEMBER", "HOST", "ADMIN"],
          status: "ACTIVE",
        },
      });
    } catch (e) {
      console.error("[bootstrap] could not ensure admin user:", e);
    }
  }

  const { registerJobHandlers } = await import("@/lib/jobs/handlers");
  const { startPoller } = await import("@/lib/jobs/scheduler");

  registerJobHandlers();
  startPoller();
}

/** Report server-side render/route errors to Sentry (when configured). */
export async function onRequestError(
  ...args: Parameters<
    Awaited<typeof import("@sentry/nextjs")>["captureRequestError"]
  >
) {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
}
