import { Resend } from "resend";
import type { ReactElement } from "react";
import type { EmailType } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// Reserved test domains (RFC 2606) + our seed/dummy users. We never dispatch to
// these — they're not real inboxes and would just bounce.
const TEST_DOMAINS = ["example.com", "example.org", "example.net", "example.edu", "test"];
function isTestRecipient(to: string): boolean {
  const domain = to.split("@")[1]?.toLowerCase() ?? "";
  return TEST_DOMAINS.includes(domain) || domain.endsWith(".test");
}

// Process-level kill switch for outbound email (used by integration self-tests
// so they never dispatch real messages). Off in normal operation.
let suppressed = false;
export function setEmailSuppressed(value: boolean) {
  suppressed = value;
}

interface SendArgs {
  to: string;
  subject: string;
  react: ReactElement;
  type: EmailType;
  userId?: string;
  tournamentId?: string;
}

/**
 * Single choke point for transactional email. Every send is recorded in
 * EmailLog (DESIGN.md §8.2). In environments without RESEND_API_KEY the email
 * is logged as `skipped` so local dev never hard-fails.
 */
export async function sendEmail({
  to,
  subject,
  react,
  type,
  userId,
  tournamentId,
}: SendArgs) {
  if (!resend || suppressed || isTestRecipient(to)) {
    if (!resend)
      console.warn(`[email] RESEND_API_KEY missing — skipping "${subject}" to ${to}`);
    else if (isTestRecipient(to))
      console.warn(`[email] test recipient — skipping "${subject}" to ${to}`);
    await logEmail({ userId, tournamentId, type, status: "skipped" });
    return { skipped: true as const };
  }

  const { data, error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject,
    react,
  });

  await logEmail({
    userId,
    tournamentId,
    type,
    providerId: data?.id,
    status: error ? "error" : "sent",
  });

  // Notification email is best-effort: a delivery failure must not roll back the
  // action that triggered it (signup, invite, roster change). Log + record, but
  // don't throw. (Magic-link delivery has its own throwing path in auth.ts.)
  if (error) {
    console.error(`[email] Resend error sending "${subject}" to ${to}: ${error.message}`);
    return { error: error.message };
  }
  return { id: data?.id };
}

async function logEmail(args: {
  userId?: string;
  tournamentId?: string;
  type: EmailType;
  providerId?: string;
  status: string;
}) {
  try {
    await prisma.emailLog.create({
      data: {
        userId: args.userId,
        tournamentId: args.tournamentId,
        type: args.type,
        providerId: args.providerId,
        status: args.status,
      },
    });
  } catch (e) {
    // Logging must never break the send path.
    console.error("[email] failed to write EmailLog", e);
  }
}
