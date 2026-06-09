import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Authoritative server-side auth helpers. Call these in server components /
 * server actions / route handlers — never trust the client (DESIGN.md §12).
 */
export async function requireUser() {
  const session = await auth();
  if (!session?.user) redirect("/signin");
  return session.user;
}

export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  const ok = roles.some((r) => user.roles.includes(r));
  if (!ok) redirect("/dashboard");
  return user;
}

export const requireHost = () => requireRole("HOST", "ADMIN");
export const requireAdmin = () => requireRole("ADMIN");

// ── Per-tournament ownership (owner-scoped management) ───────────────────────

/** Is this user an assigned host of the tournament? */
export async function isTournamentHost(
  userId: string,
  tournamentId: string,
): Promise<boolean> {
  const row = await prisma.tournamentHost.findUnique({
    where: { tournamentId_userId: { tournamentId, userId } },
  });
  return Boolean(row);
}

/** Can this user manage the tournament? Admins, or an assigned (co-)host. */
export async function canManageTournament(
  user: { id: string; roles: Role[] },
  tournamentId: string,
): Promise<boolean> {
  if (user.roles.includes("ADMIN")) return true;
  return isTournamentHost(user.id, tournamentId);
}

/** Throws unless the current user may manage this tournament. */
export async function requireTournamentManager(tournamentId: string) {
  const user = await requireUser();
  if (await canManageTournament(user, tournamentId)) return user;
  throw new Error("You don't manage this tournament.");
}

// ── Group (season) ownership — owner + co-owners, like tournaments ───────────

/** Is this user an owner/co-owner of the group? */
export async function isGroupManager(
  userId: string,
  groupId: string,
): Promise<boolean> {
  const row = await prisma.groupManager.findUnique({
    where: { groupId_userId: { groupId, userId } },
  });
  return Boolean(row);
}

/** Can this user manage the group? Admins, or an owner/co-owner. */
export async function canManageGroup(
  user: { id: string; roles: Role[] },
  groupId: string,
): Promise<boolean> {
  if (user.roles.includes("ADMIN")) return true;
  return isGroupManager(user.id, groupId);
}

/** Throws unless the current user may manage this group. */
export async function requireGroupManager(groupId: string) {
  const user = await requireUser();
  if (await canManageGroup(user, groupId)) return user;
  throw new Error("You don't manage this group.");
}

/** Throws unless the user may manage every tournament in the series (or is admin). */
export async function requireSeriesManager(seriesId: string) {
  const user = await requireUser();
  if (user.roles.includes("ADMIN")) return user;
  const tournaments = await prisma.tournament.findMany({
    where: { seriesId },
    select: { id: true },
  });
  const hosted = await prisma.tournamentHost.findMany({
    where: { userId: user.id, tournamentId: { in: tournaments.map((t) => t.id) } },
    select: { tournamentId: true },
  });
  const hostedSet = new Set(hosted.map((h) => h.tournamentId));
  if (tournaments.length > 0 && tournaments.every((t) => hostedSet.has(t.id))) {
    return user;
  }
  throw new Error("You don't manage this series.");
}
