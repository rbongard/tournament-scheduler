import { z } from "zod";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email/resend";
import { EmailChangeEmail } from "@/lib/email/templates/EmailChangeEmail";
import { getEmailBrand } from "@/lib/club";
import { rateLimit } from "@/lib/rate-limit";

const emailSchema = z.string().trim().toLowerCase().email();

export type EmailChangeResult = { ok: true } | { ok: false; error: string };

/**
 * Start an email-address change. A confirmation link is sent to the NEW address;
 * nothing changes until it's clicked. Callable for yourself or (by an admin) for
 * another user — authorization is enforced by the calling action.
 */
export async function requestEmailChange(
  userId: string,
  rawEmail: string,
): Promise<EmailChangeResult> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };
  const newEmail = parsed.data;

  // Cap change requests per user (anti-abuse for the new-address inbox).
  const { ok } = rateLimit(`email-change:${userId}`, 5, 60 * 60 * 1000);
  if (!ok) {
    return { ok: false, error: "Too many requests — please try again later." };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) return { ok: false, error: "User not found." };
  if (user.email.toLowerCase() === newEmail) {
    return { ok: false, error: "That's already the current email." };
  }
  const taken = await prisma.user.findUnique({
    where: { email: newEmail },
    select: { id: true },
  });
  if (taken) return { ok: false, error: "That email is already in use." };

  // Only the latest request should be live.
  await prisma.emailChangeRequest.deleteMany({ where: { userId } });
  const token = randomUUID();
  await prisma.emailChangeRequest.create({
    data: {
      userId,
      newEmail,
      token,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const base = env.AUTH_URL ?? "http://localhost:3000";
  const url = new URL(`/confirm-email?token=${token}`, base).toString();
  const { clubName, logoUrl, emoji } = await getEmailBrand();
  await sendEmail({
    to: newEmail,
    subject: `Confirm your new email — ${clubName}`,
    react: EmailChangeEmail({ newEmail, url, clubName, logoUrl, emoji }),
    type: "EMAIL_CHANGE",
    userId,
  });
  return { ok: true };
}

/** Read a pending request for display (does not consume it). */
export async function peekEmailChange(
  token: string,
): Promise<{ newEmail: string } | null> {
  const req = await prisma.emailChangeRequest.findUnique({
    where: { token },
    select: { newEmail: true, expiresAt: true },
  });
  if (!req || req.expiresAt < new Date()) return null;
  return { newEmail: req.newEmail };
}

/** Apply a confirmed email change. Idempotent-safe: the token is single-use. */
export async function confirmEmailChange(
  token: string,
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const req = await prisma.emailChangeRequest.findUnique({ where: { token } });
  if (!req) return { ok: false, error: "This link is invalid or has already been used." };
  if (req.expiresAt < new Date()) {
    await prisma.emailChangeRequest.delete({ where: { id: req.id } }).catch(() => {});
    return { ok: false, error: "This link has expired — please request the change again." };
  }
  const newEmail = req.newEmail.toLowerCase();
  const taken = await prisma.user.findFirst({
    where: { email: newEmail, NOT: { id: req.userId } },
    select: { id: true },
  });
  if (taken) {
    await prisma.emailChangeRequest.delete({ where: { id: req.id } }).catch(() => {});
    return { ok: false, error: "That email is now in use by another account." };
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: req.userId },
      data: { email: newEmail, emailVerified: new Date() },
    }),
    prisma.emailChangeRequest.deleteMany({ where: { userId: req.userId } }),
  ]);
  return { ok: true, email: newEmail };
}
