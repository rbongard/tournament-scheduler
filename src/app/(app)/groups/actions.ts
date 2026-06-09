"use server";

import { revalidatePath } from "next/cache";
import { requireHost, requireGroupManager } from "@/lib/guards";
import { prisma } from "@/lib/prisma";

export type GroupState = { error?: string };

/** Create a new group/season; the creator becomes its owner (and a manager). */
export async function createGroup(
  _prev: GroupState,
  formData: FormData,
): Promise<GroupState> {
  const host = await requireHost();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Name is required." };
  if (name.length > 80) return { error: "Name is too long." };

  await prisma.group.create({
    data: {
      name,
      createdById: host.id,
      managers: { create: { userId: host.id } },
    },
  });
  revalidatePath("/groups");
  return {};
}

export async function renameGroup(id: string, name: string): Promise<GroupState> {
  await requireGroupManager(id);
  const trimmed = name.trim();
  if (!trimmed) return { error: "Name is required." };
  await prisma.group.update({ where: { id }, data: { name: trimmed } });
  revalidatePath("/groups");
  revalidatePath("/stats");
  return {};
}

export async function archiveGroup(id: string) {
  await requireGroupManager(id);
  await prisma.group.update({
    where: { id },
    data: { archived: true, archivedAt: new Date() },
  });
  revalidatePath("/groups");
  revalidatePath("/stats");
}

/** Permanently delete an EMPTY group (no tournaments). Non-empty groups must be
 *  archived instead — deleting one would orphan its results. */
export async function deleteGroup(id: string): Promise<GroupState> {
  await requireGroupManager(id);
  const count = await prisma.tournament.count({ where: { groupId: id } });
  if (count > 0) {
    return { error: "This group has tournaments — archive it instead of deleting." };
  }
  // GroupManager rows cascade on group delete.
  await prisma.group.delete({ where: { id } });
  revalidatePath("/groups");
  revalidatePath("/stats");
  return {};
}

export async function unarchiveGroup(id: string) {
  await requireGroupManager(id);
  await prisma.group.update({
    where: { id },
    data: { archived: false, archivedAt: null },
  });
  revalidatePath("/groups");
  revalidatePath("/stats");
}

export async function addGroupCoOwner(groupId: string, userId: string) {
  await requireGroupManager(groupId);
  await prisma.groupManager.upsert({
    where: { groupId_userId: { groupId, userId } },
    update: {},
    create: { groupId, userId },
  });
  revalidatePath("/groups");
}

export async function removeGroupCoOwner(groupId: string, userId: string) {
  await requireGroupManager(groupId);
  const count = await prisma.groupManager.count({ where: { groupId } });
  if (count <= 1) throw new Error("A group must keep at least one owner.");
  await prisma.groupManager.deleteMany({ where: { groupId, userId } });
  revalidatePath("/groups");
}
