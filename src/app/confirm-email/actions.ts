"use server";

import { redirect } from "next/navigation";
import { confirmEmailChange } from "@/lib/email-change";

export async function confirmEmailChangeAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const res = await confirmEmailChange(token);
  if (res.ok) redirect(`/confirm-email?done=${encodeURIComponent(res.email)}`);
  redirect(`/confirm-email?error=${encodeURIComponent(res.error)}`);
}
