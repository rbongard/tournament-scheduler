"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { requestEmailChange } from "@/lib/email-change";

export type EmailChangeFormState = { ok?: boolean; error?: string; message?: string };

/** Start changing your own sign-in email (confirmation link sent to the new one). */
export async function requestMyEmailChange(
  _prev: EmailChangeFormState,
  formData: FormData,
): Promise<EmailChangeFormState> {
  const user = await requireUser();
  const email = String(formData.get("email") ?? "").trim();
  const res = await requestEmailChange(user.id, email);
  if (!res.ok) return { error: res.error };
  return { ok: true, message: `Confirmation link sent to ${email}. Click it to finish the change.` };
}

const profileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  // Public display name (unique). Optional — falls back to name when unset.
  displayName: z
    .union([z.string().trim().min(2, "Display name is too short").max(40), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
  // Bounds span both scales: skill = pickleball 2–5 / tennis NTRP 1–7;
  // secondary rating = DUPR (2–8) or UTR (1–16.5).
  skillLevel: z
    .union([z.coerce.number().min(1).max(7), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
  duprRating: z
    .union([z.coerce.number().min(1).max(17), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
});

export type ProfileState = { ok?: boolean; error?: string };

export async function updateProfile(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    displayName: formData.get("displayName") ?? "",
    skillLevel: formData.get("skillLevel") ?? "",
    duprRating: formData.get("duprRating") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  // Display names are unique (case-insensitive). Check before writing for a clean
  // message; the DB unique index is the race-safe backstop (caught below).
  if (parsed.data.displayName) {
    const taken = await prisma.user.findFirst({
      where: {
        displayName: { equals: parsed.data.displayName, mode: "insensitive" },
        id: { not: user.id },
      },
      select: { id: true },
    });
    if (taken) return { error: "That display name is already taken." };
  }

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: parsed.data.name,
        displayName: parsed.data.displayName,
        skillLevel: parsed.data.skillLevel,
        duprRating: parsed.data.duprRating,
        notificationPrefs: {
          roster: formData.get("notifyRoster") === "on",
          reminders: formData.get("notifyReminders") === "on",
        },
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "That display name is already taken." };
    }
    throw e;
  }

  revalidatePath("/profile");
  return { ok: true };
}
