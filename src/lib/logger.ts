/**
 * Tiny structured logger. Emits one JSON line per event (easy to grep/ship), and
 * forwards warnings/errors to Sentry when SENTRY_DSN is configured.
 */
type Level = "info" | "warn" | "error";

function emit(level: Level, message: string, meta?: Record<string, unknown>) {
  const line = JSON.stringify({
    t: new Date().toISOString(),
    level,
    message,
    ...meta,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

async function toSentry(error: unknown, meta?: Record<string, unknown>) {
  if (!process.env.SENTRY_DSN) return;
  try {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureException(error, meta ? { extra: meta } : undefined);
  } catch {
    /* never let logging throw */
  }
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => emit("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => emit("warn", message, meta),
  error: (message: string, error?: unknown, meta?: Record<string, unknown>) => {
    emit("error", message, { ...meta, err: error instanceof Error ? error.message : String(error) });
    if (error !== undefined) void toSentry(error, { message, ...meta });
  },
};
