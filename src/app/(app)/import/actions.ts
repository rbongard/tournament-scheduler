"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export type ImportState = { ok?: boolean; error?: string; message?: string };

const IMPORT_TEMPLATE_NAME = "Imported history (system)";

/** A hidden, archived template that imported tournaments hang off of (Tournament
 *  requires a templateId; imported events have no real template). */
async function importTemplateId(): Promise<string> {
  const existing = await prisma.tournamentTemplate.findFirst({
    where: { name: IMPORT_TEMPLATE_NAME, archived: true },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await prisma.tournamentTemplate.create({
    data: {
      name: IMPORT_TEMPLATE_NAME,
      archived: true,
      formatType: "INDIVIDUAL_ROUND_ROBIN",
      minPlayers: 0,
      maxPlayers: 0,
      capacity: 0,
    },
    select: { id: true },
  });
  return created.id;
}

const resultSchema = z.object({
  userId: z.string().min(1),
  rank: z.coerce.number().int().min(1),
  wins: z.coerce.number().int().min(0),
  losses: z.coerce.number().int().min(0),
  points: z.coerce.number().int(),
  pointsFor: z.coerce.number().int().min(0).default(0),
  pointsAgainst: z.coerce.number().int().min(0).default(0),
});

/**
 * Admin: record a historical (pre-system) tournament as final standings only.
 * Creates a COMPLETED, `imported` Tournament in a group plus one StandingSnapshot
 * per player — which the Stats pages aggregate automatically. Players may be
 * pre-seeded (PROVISIONAL) or active members.
 */
export async function createImportedTournament(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const admin = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const dateStr = String(formData.get("date") ?? "").trim();
  const groupId = String(formData.get("groupId") ?? "").trim();

  if (!title) return { error: "Title is required." };
  if (!groupId) return { error: "Pick a group." };
  const startsAt = new Date(dateStr);
  if (Number.isNaN(startsAt.getTime())) return { error: "Enter a valid date." };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("results") ?? "[]"));
  } catch {
    return { error: "Could not read the results." };
  }
  const parsed = z.array(resultSchema).min(1, "Add at least one player result").safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid results." };
  }
  const results = parsed.data;

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { id: true, archived: true },
  });
  if (!group) return { error: "Group not found." };
  if (group.archived) return { error: "That group is archived." };

  const userIds = results.map((r) => r.userId);
  if (new Set(userIds).size !== userIds.length) {
    return { error: "A player is listed more than once." };
  }
  const found = await prisma.user.count({ where: { id: { in: userIds } } });
  if (found !== userIds.length) return { error: "One or more players were not found." };

  const templateId = await importTemplateId();

  const tournament = await prisma.$transaction(async (tx) => {
    const t = await tx.tournament.create({
      data: {
        title,
        startsAt,
        groupId,
        templateId,
        imported: true,
        status: "COMPLETED",
        completedAt: new Date(),
        capacity: results.length,
        createdById: admin.id,
      },
    });
    await tx.standingSnapshot.createMany({
      data: results.map((r) => ({
        tournamentId: t.id,
        userId: r.userId,
        rank: r.rank,
        wins: r.wins,
        losses: r.losses,
        points: r.points,
        pointsFor: r.pointsFor,
        pointsAgainst: r.pointsAgainst,
      })),
    });
    return t;
  });

  await writeAudit({
    actorId: admin.id,
    entity: "Tournament",
    entityId: tournament.id,
    action: "IMPORT",
    after: { title, groupId, players: results.length },
  });

  revalidatePath("/stats");
  revalidatePath(`/stats/${groupId}`);
  revalidatePath("/import");
  return { ok: true, message: `Imported “${title}” with ${results.length} players.` };
}
