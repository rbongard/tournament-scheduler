import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Self-contained, container-safe durable job scheduler (DESIGN.md §8). Jobs live
 * in the `ScheduledJob` table; due jobs are claimed atomically with
 * `FOR UPDATE SKIP LOCKED`, so running the poller in every app replica (or a
 * dedicated worker) never double-processes a job. This is the active job engine
 * — no external daemon or cloud dependency, which suits the Dockerized
 * deployment. The Inngest scaffolding remains as an optional alternative.
 */

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

const handlers = new Map<string, JobHandler>();

export function registerHandler(type: string, handler: JobHandler) {
  handlers.set(type, handler);
}

export function registeredJobTypes(): string[] {
  return [...handlers.keys()];
}

/** Enqueue a job to run at (or after) `runAt`. */
export async function scheduleJob(
  type: string,
  runAt: Date,
  payload: Record<string, unknown>,
) {
  await prisma.scheduledJob.create({
    data: { type, runAt, payload: payload as Prisma.InputJsonValue, status: "pending" },
  });
}

interface DueJob {
  id: string;
  type: string;
  payload: Record<string, unknown>;
}

/**
 * Process all due jobs. Each job is claimed in its own transaction using
 * SKIP LOCKED so concurrent pollers don't collide. Returns counts.
 */
export async function processDueJobs(
  now: Date = new Date(),
  limit = 25,
): Promise<{ processed: number; failed: number }> {
  let processed = 0;
  let failed = 0;

  for (let i = 0; i < limit; i++) {
    const job = await claimNextDueJob(now);
    if (!job) break;

    const handler = handlers.get(job.type);
    try {
      if (!handler) throw new Error(`No handler for job type "${job.type}"`);
      await handler(job.payload);
      await prisma.scheduledJob.update({
        where: { id: job.id },
        data: { status: "done" },
      });
      processed++;
    } catch (e) {
      failed++;
      console.error(`[jobs] ${job.type} (${job.id}) failed:`, e);
      await prisma.scheduledJob.update({
        where: { id: job.id },
        data: { status: "error" },
      });
    }
  }

  return { processed, failed };
}

/** Atomically claim the next due job (marks it `processing`). */
async function claimNextDueJob(now: Date): Promise<DueJob | null> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<DueJob[]>`
      SELECT id, type, payload
      FROM "ScheduledJob"
      WHERE status = 'pending' AND "runAt" <= ${now}
      ORDER BY "runAt" ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `;
    const job = rows[0];
    if (!job) return null;
    await tx.scheduledJob.update({
      where: { id: job.id },
      data: { status: "processing" },
    });
    return job;
  });
}

// ── In-process poller ────────────────────────────────────────────────────────

const POLL_MS = 20_000;
const g = globalThis as unknown as { __jobPoller?: NodeJS.Timeout };

/**
 * Start the background poller. Guarded so it runs once per process. Disabled by
 * setting DISABLE_SCHEDULER=true (e.g. when an external cron hits /api/jobs/tick
 * or a dedicated worker container owns processing).
 */
export function startPoller() {
  if (process.env.DISABLE_SCHEDULER === "true") return;
  if (g.__jobPoller) return;

  g.__jobPoller = setInterval(async () => {
    try {
      await processDueJobs();
    } catch (e) {
      console.error("[jobs] poller error:", e);
    }
  }, POLL_MS);
  // Don't keep the event loop alive solely for the poller.
  g.__jobPoller.unref?.();
  console.log("[jobs] scheduler poller started");
}
