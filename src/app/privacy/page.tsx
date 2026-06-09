import Link from "next/link";
import { getClubName } from "@/lib/club";

export const dynamic = "force-dynamic";

export const metadata = { title: "Privacy Policy" };

export default async function PrivacyPage() {
  const club = await getClubName();
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <article className="prose-sm flex flex-col gap-4 text-sm leading-relaxed text-ink">
        <h1 className="text-2xl font-bold text-navy">Privacy Policy</h1>
        <p className="text-xs text-gray-500">
          A starting-point template — review with your own legal counsel before
          relying on it.
        </p>

        <p>
          This policy explains how {club} handles personal information in its
          tournament scheduling app (the “Service”).
        </p>

        <h2 className="text-lg font-semibold text-navy">What we collect</h2>
        <ul className="list-disc pl-5">
          <li>Your name and email address (from your club invitation).</li>
          <li>Optional profile details: skill level and external rating.</li>
          <li>Tournament activity: sign-ups, roster status, scores, and standings.</li>
          <li>Operational logs (e.g. emails sent, roster/score changes) for accountability.</li>
        </ul>

        <h2 className="text-lg font-semibold text-navy">How we use it</h2>
        <p>
          To run the club’s tournaments: placing you on rosters, generating
          schedules, recording results, and sending the notifications described in
          the{" "}
          <Link href="/terms" className="text-royal hover:underline">
            Terms of Use
          </Link>
          . We don’t sell your information or use it for advertising.
        </p>

        <h2 className="text-lg font-semibold text-navy">Who can see it</h2>
        <p>
          Your name, skill level, roster status, and results are visible to other
          {" "}{club} members within the app. Your email is used for sign-in and
          notifications and isn’t shown to other members. Email delivery is handled
          by our email provider (Resend) solely to send these messages.
        </p>

        <h2 className="text-lg font-semibold text-navy">Retention</h2>
        <p>
          Tournament results are retained as part of the club’s historical record.
          Completed tournaments and their scores are kept; cancelled tournaments
          may be deleted by hosts.
        </p>

        <h2 className="text-lg font-semibold text-navy">Your choices</h2>
        <p>
          You can update your name, ratings, and notification preferences, and
          change your sign-in email (with confirmation), from your profile. To
          request access to or deletion of your personal data, contact your club
          administrator.
        </p>

        <h2 className="text-lg font-semibold text-navy">Contact</h2>
        <p>For any privacy question, contact your {club} administrator.</p>

        <p className="pt-4">
          <Link href="/signin" className="text-royal hover:underline">
            ← Back to sign in
          </Link>
        </p>
      </article>
    </main>
  );
}
