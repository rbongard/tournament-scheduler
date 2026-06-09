import { randomBytes } from "crypto";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/resend";
import { InvitationEmail } from "@/lib/email/templates/InvitationEmail";
import { getEmailBrand } from "@/lib/club";
import { env } from "@/lib/env";

const INVITE_TTL_DAYS = 14;

function appUrl(path: string): string {
  const base = env.AUTH_URL ?? "http://localhost:3000";
  return new URL(path, base).toString();
}

/**
 * Create (or refresh) a pending invitation for an email and send the invite.
 * The invitation whitelists the email for the invite-only sign-in gate
 * (auth.ts) and carries the requested name/roles, which are applied when the
 * user first signs in (auth.ts events.createUser → applyInvitationOnCreate).
 */
/** Create/refresh a pending invitation row and email the invite. No checks — the
 *  callers decide whether an existing User is allowed (pre-seeded members are). */
async function issueInvitation(opts: {
  email: string;
  name?: string;
  roles: Role[];
  invitedById: string;
}) {
  const email = opts.email.trim().toLowerCase();
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
  const roles = opts.roles.length ? opts.roles : (["MEMBER"] as Role[]);

  // One active invite per email: replace any prior pending invite.
  await prisma.invitation.deleteMany({ where: { email, status: "PENDING" } });
  const invitation = await prisma.invitation.create({
    data: {
      email,
      name: opts.name?.trim() || null,
      roles,
      token,
      status: "PENDING",
      invitedById: opts.invitedById,
      expiresAt,
    },
  });

  const acceptUrl = appUrl(`/invite/${token}`);
  const { clubName, logoUrl, emoji } = await getEmailBrand();
  await sendEmail({
    to: email,
    subject: `You're invited to ${clubName}`,
    react: InvitationEmail({ acceptUrl, name: opts.name, clubName, logoUrl, emoji }),
    type: "INVITATION",
  });

  return invitation;
}

export async function createInvitation(opts: {
  email: string;
  name?: string;
  roles: Role[];
  invitedById: string;
}) {
  const email = opts.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new Error("That email is already a member.");
  }
  return issueInvitation({ ...opts, email });
}

/**
 * Send the invitation to a pre-seeded (already-created) member. Reuses the same
 * token/email flow; on sign-in the existing account is claimed (auth.ts signIn),
 * so any back-data attached to it is preserved.
 */
export async function inviteExistingUser(userId: string, invitedById: string) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, name: true, roles: true, status: true },
  });
  if (u.status === "DISABLED") throw new Error("That member is disabled.");
  return issueInvitation({
    email: u.email,
    name: u.name ?? undefined,
    roles: u.roles,
    invitedById,
  });
}

/** Look up a usable (pending, unexpired) invitation by token. */
export async function getValidInvitation(token: string) {
  const invite = await prisma.invitation.findUnique({ where: { token } });
  if (!invite || invite.status !== "PENDING" || invite.expiresAt < new Date()) {
    return null;
  }
  return invite;
}

/**
 * Apply a pending invitation to a freshly-created user: set name/roles,
 * activate them, and mark the invitation accepted. Idempotent. Called from the
 * Auth.js createUser event.
 */
export async function applyInvitationOnCreate(email: string) {
  const normalized = email.toLowerCase();
  const invite = await prisma.invitation.findFirst({
    where: { email: normalized, status: "PENDING" },
    orderBy: { createdAt: "desc" },
  });

  await prisma.user.update({
    where: { email: normalized },
    data: {
      status: "ACTIVE",
      roles: invite?.roles?.length ? invite.roles : ["MEMBER"],
      ...(invite?.name ? { name: invite.name } : {}),
    },
  });

  if (invite) {
    await prisma.invitation.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
  }
}
