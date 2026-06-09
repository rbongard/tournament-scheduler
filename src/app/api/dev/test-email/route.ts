import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guards";
import { sendEmail } from "@/lib/email/resend";
import { TestEmail } from "@/lib/email/templates/TestEmail";
import { getEmailBrand } from "@/lib/club";

/** Admin-only smoke test for the Resend pipeline: POST /api/dev/test-email */
export async function POST() {
  const admin = await requireAdmin();
  const { clubName, logoUrl, emoji } = await getEmailBrand();
  const result = await sendEmail({
    to: admin.email!,
    subject: `${clubName} — test email`,
    react: TestEmail({ name: admin.name ?? undefined, clubName, logoUrl, emoji }),
    type: "TEST",
    userId: admin.id,
  });
  return NextResponse.json({ ok: true, result });
}
