"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma, type Role } from "@prisma/client";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { inviteExistingUser } from "@/lib/invitations";
import { requestEmailChange } from "@/lib/email-change";
import { writeAudit } from "@/lib/audit";

export type ActionState = { ok?: boolean; error?: string; message?: string };

/**
 * Whether a member has any tournament history or owns content — i.e. anything
 * that deleting them would orphan or lose. StandingSnapshot.userId is a loose
 * string (no FK), so it must be checked explicitly; the rest are FK relations.
 */
export async function memberHasHistory(userId: string): Promise<boolean> {
  const [snapshots, regs, hosted, scored, createdT, createdTpl, createdG, managed] =
    await Promise.all([
      prisma.standingSnapshot.count({ where: { userId } }),
      prisma.registration.count({ where: { userId } }),
      prisma.tournamentHost.count({ where: { userId } }),
      prisma.tournamentScorekeeper.count({ where: { userId } }),
      prisma.tournament.count({ where: { createdById: userId } }),
      prisma.tournamentTemplate.count({ where: { createdById: userId } }),
      prisma.group.count({ where: { createdById: userId } }),
      prisma.groupManager.count({ where: { userId } }),
    ]);
  return (
    snapshots + regs + hosted + scored + createdT + createdTpl + createdG + managed > 0
  );
}

/**
 * Admin: permanently delete a member that has no history. Members who have
 * played, hosted, scored, created, or own results can't be deleted (it would
 * orphan their records) — disable them instead.
 */
export async function deleteMember(userId: string): Promise<ActionState> {
  const admin = await requireAdmin();
  if (userId === admin.id) {
    return { error: "You can't delete your own account." };
  }
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true },
  });
  if (!target) return { error: "Member not found." };

  if (await memberHasHistory(userId)) {
    return {
      error:
        "This member has tournament history or owns content — disable them instead of deleting.",
    };
  }

  await writeAudit({
    actorId: admin.id,
    entity: "User",
    entityId: userId,
    action: "DELETE_MEMBER",
    before: { email: target.email, name: target.name },
  });
  // Incidental rows (accounts, sessions, email logs, etc.) cascade / null out.
  await prisma.user.delete({ where: { id: userId } });
  revalidatePath("/members");
  return { ok: true, message: `Deleted ${target.name ?? target.email}.` };
}

const createMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  name: z
    .union([z.string().trim().min(1).max(80), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
  displayName: z
    .union([z.string().trim().min(2, "Display name is too short").max(40), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
  roles: z.array(z.enum(["MEMBER", "HOST", "ADMIN"])).min(1, "Pick at least one role"),
  skillLevel: z
    .union([z.coerce.number().min(1).max(7), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
});

/**
 * Admin: add a member. Always creates the account now (status PROVISIONAL, which
 * blocks sign-in); by default it then sends the invite (→ INVITED). Tick "pre-seed
 * only" to skip the email — useful for filling in back-data first and inviting
 * later. Either way the person claims this exact account on first sign-in.
 */
export async function createMember(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = createMemberSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    displayName: formData.get("displayName") ?? "",
    roles: formData.getAll("roles"),
    skillLevel: formData.get("skillLevel") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { email, name, displayName, roles, skillLevel } = parsed.data;
  const preseedOnly = formData.get("preseed") === "on";

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return { error: "A member with that email already exists." };
  }
  if (displayName) {
    const taken = await prisma.user.findFirst({
      where: { displayName: { equals: displayName, mode: "insensitive" } },
      select: { id: true },
    });
    if (taken) return { error: "That display name is already taken." };
  }

  let user;
  try {
    user = await prisma.user.create({
      data: { email, name, displayName, roles, skillLevel, status: "PROVISIONAL" },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "That email or display name is already taken." };
    }
    throw e;
  }

  const label = name ?? email;
  if (preseedOnly) {
    revalidatePath("/members");
    return { ok: true, message: `Added ${label}. Send the invite when you're ready.` };
  }

  try {
    await inviteExistingUser(user.id, admin.id);
    await prisma.user.update({ where: { id: user.id }, data: { status: "INVITED" } });
  } catch (e) {
    revalidatePath("/members");
    const why = e instanceof Error ? e.message : "the email failed";
    return {
      ok: true,
      message: `Added ${label}, but the invite couldn't send (${why}). Use "Send invite" to retry.`,
    };
  }
  revalidatePath("/members");
  return { ok: true, message: `Invited ${label}.` };
}

/** Admin: send (or resend) the invite to a pre-seeded/invited member. */
export async function sendInvite(userId: string): Promise<ActionState> {
  const admin = await requireAdmin();
  try {
    await inviteExistingUser(userId, admin.id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not send invite." };
  }
  await prisma.user.updateMany({
    where: { id: userId, status: "PROVISIONAL" },
    data: { status: "INVITED" },
  });
  revalidatePath("/members");
  return { ok: true, message: "Invitation sent." };
}

/** Admin: set (or clear) a member's public display name. Unique, case-insensitive. */
export async function setMemberDisplayName(
  userId: string,
  value: string,
): Promise<ActionState> {
  await requireAdmin();
  const displayName = value.trim() || null;
  if (displayName && displayName.length < 2) {
    return { error: "Display name is too short." };
  }
  if (displayName) {
    const taken = await prisma.user.findFirst({
      where: {
        displayName: { equals: displayName, mode: "insensitive" },
        id: { not: userId },
      },
      select: { id: true },
    });
    if (taken) return { error: "That display name is already taken." };
  }
  try {
    await prisma.user.update({ where: { id: userId }, data: { displayName } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "That display name is already taken." };
    }
    throw e;
  }
  revalidatePath("/members");
  return { ok: true, message: displayName ? `Display name set to "${displayName}".` : "Display name cleared." };
}

/** Admin: set a member's roles. */
export async function setMemberRoles(userId: string, roles: Role[]) {
  await requireAdmin();
  await prisma.user.update({
    where: { id: userId },
    data: { roles: roles.length ? roles : ["MEMBER"] },
  });
  revalidatePath("/members");
}

/** Admin: enable/disable a member (disabled users cannot sign in). */
export async function setMemberStatus(userId: string, disabled: boolean) {
  const admin = await requireAdmin();
  if (admin.id === userId) {
    throw new Error("You cannot disable your own account.");
  }
  await prisma.user.update({
    where: { id: userId },
    data: { status: disabled ? "DISABLED" : "ACTIVE" },
  });
  revalidatePath("/members");
}

/** Admin: start changing a member's email (confirmation link goes to the new one). */
export async function adminRequestEmailChange(
  userId: string,
  newEmail: string,
): Promise<ActionState> {
  await requireAdmin();
  const res = await requestEmailChange(userId, newEmail);
  if (!res.ok) return { error: res.error };
  return { ok: true, message: `Confirmation link sent to ${newEmail.trim()}.` };
}

/** Admin: revoke a pending invitation. */
export async function revokeInvitation(invitationId: string) {
  await requireAdmin();
  await prisma.invitation.update({
    where: { id: invitationId },
    data: { status: "REVOKED" },
  });
  revalidatePath("/members");
}
