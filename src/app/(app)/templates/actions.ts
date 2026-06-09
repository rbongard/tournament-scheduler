"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import {
  templateInputSchema,
  deriveCapacity,
  TIE_BREAKERS,
} from "@/domain/templates/schema";
import { sortOffsetsDesc } from "@/domain/time/offset";

export type TemplateState = { error?: string; fieldErrors?: Record<string, string> };

/** Parse the template form into validated input. */
function parseForm(formData: FormData) {
  const reminderOffsets = String(formData.get("reminderOffsets") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const tieBreakers = TIE_BREAKERS.filter(
    (t) => formData.get(`tb_${t}`) === "on",
  );

  return templateInputSchema.safeParse({
    name: formData.get("name"),
    formatType: formData.get("formatType"),
    partnerCycles: formData.get("partnerCycles"),
    minPlayers: formData.get("minPlayers"),
    maxPlayers: formData.get("maxPlayers"),
    courtCount: formData.get("courtCount"),
    alternateSlots: formData.get("alternateSlots"),
    waitlistEnabled: formData.get("waitlistEnabled") === "on",
    alt2DelayMinutes: formData.get("alt2DelayMinutes"),
    offerExpiryMinutes: formData.get("offerExpiryMinutes"),
    gameTo: formData.get("gameTo"),
    winBy: formData.get("winBy"),
    scoringType: formData.get("scoringType"),
    pointsPerWin: formData.get("pointsPerWin"),
    pointsPerLoss: formData.get("pointsPerLoss"),
    tieBreakers: tieBreakers.length ? tieBreakers : ["POINT_DIFF"],
    reminderOffsets,
    signupOpensOffset: formData.get("signupOpensOffset"),
    signupClosesOffset: formData.get("signupClosesOffset"),
    selfWithdrawDeadline: formData.get("selfWithdrawDeadline"),
  });
}

export async function createTemplate(
  _prev: TemplateState,
  formData: FormData,
): Promise<TemplateState> {
  const host = await requireAdmin();
  const parsed = parseForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const d = parsed.data;
  await prisma.tournamentTemplate.create({
    data: {
      name: d.name,
      formatType: d.formatType,
      partnerCycles: d.partnerCycles,
      minPlayers: d.minPlayers,
      maxPlayers: d.maxPlayers,
      courtCount: d.courtCount,
      capacity: deriveCapacity(d),
      alternateSlots: d.alternateSlots,
      waitlistEnabled: d.waitlistEnabled,
      alt2DelayMinutes: d.alt2DelayMinutes,
      offerExpiryMinutes: d.offerExpiryMinutes,
      gameTo: d.gameTo,
      winBy: d.winBy,
      scoringType: d.scoringType,
      pointsPerWin: d.pointsPerWin,
      pointsPerLoss: d.pointsPerLoss,
      tieBreakers: d.tieBreakers,
      reminderCadence: sortOffsetsDesc(d.reminderOffsets).map((o) => ({ offset: o })),
      signupOpensOffset: d.signupOpensOffset,
      signupClosesOffset: d.signupClosesOffset,
      selfWithdrawDeadline: d.selfWithdrawDeadline,
      createdById: host.id,
    },
  });
  revalidatePath("/templates");
  redirect("/templates");
}

export async function updateTemplate(
  id: string,
  _prev: TemplateState,
  formData: FormData,
): Promise<TemplateState> {
  await requireAdmin();
  const parsed = parseForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const d = parsed.data;
  await prisma.tournamentTemplate.update({
    where: { id },
    data: {
      name: d.name,
      formatType: d.formatType,
      partnerCycles: d.partnerCycles,
      minPlayers: d.minPlayers,
      maxPlayers: d.maxPlayers,
      courtCount: d.courtCount,
      capacity: deriveCapacity(d),
      alternateSlots: d.alternateSlots,
      waitlistEnabled: d.waitlistEnabled,
      alt2DelayMinutes: d.alt2DelayMinutes,
      offerExpiryMinutes: d.offerExpiryMinutes,
      gameTo: d.gameTo,
      winBy: d.winBy,
      scoringType: d.scoringType,
      pointsPerWin: d.pointsPerWin,
      pointsPerLoss: d.pointsPerLoss,
      tieBreakers: d.tieBreakers,
      reminderCadence: sortOffsetsDesc(d.reminderOffsets).map((o) => ({ offset: o })),
      signupOpensOffset: d.signupOpensOffset,
      signupClosesOffset: d.signupClosesOffset,
      selfWithdrawDeadline: d.selfWithdrawDeadline,
    },
  });
  revalidatePath("/templates");
  redirect("/templates");
}

export async function deleteTemplate(id: string) {
  await requireAdmin();
  const used = await prisma.tournament.count({ where: { templateId: id } });
  if (used > 0) {
    throw new Error("This template is used by tournaments and cannot be deleted.");
  }
  await prisma.tournamentTemplate.delete({ where: { id } });
  revalidatePath("/templates");
}
