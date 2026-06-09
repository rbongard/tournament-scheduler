import { registerHandler } from "@/lib/jobs/scheduler";
import { expireOffer } from "@/lib/escalation";
import { sendReminder } from "@/lib/reminders";

/**
 * Register all durable job handlers. Imported for its side effects by the
 * scheduler bootstrap (instrumentation) and the /api/jobs/tick route.
 */
let registered = false;

export function registerJobHandlers() {
  if (registered) return;
  registered = true;

  registerHandler("alternate.offer.expire", async (payload) => {
    await expireOffer(String(payload.offerId));
  });

  registerHandler("reminder.send", async (payload) => {
    await sendReminder(String(payload.tournamentId), String(payload.offset));
  });
}
