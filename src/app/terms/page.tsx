import Link from "next/link";
import { getClubName } from "@/lib/club";

export const dynamic = "force-dynamic";

export const metadata = { title: "Terms of Use" };

export default async function TermsPage() {
  const club = await getClubName();
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <article className="prose-sm flex flex-col gap-4 text-sm leading-relaxed text-ink">
        <h1 className="text-2xl font-bold text-navy">Terms of Use</h1>
        <p className="text-xs text-gray-500">
          A starting-point template — review with your own legal counsel before
          relying on it.
        </p>

        <p>
          These Terms govern your use of the {club} tournament scheduling app (the
          “Service”). By signing in you agree to them.
        </p>

        <h2 className="text-lg font-semibold text-navy">1. Membership &amp; access</h2>
        <p>
          The Service is invite-only and for the use of {club} members. Your
          account is personal to you; don’t share your sign-in link. {club} may
          suspend or remove access for conduct that disrupts events or other
          members.
        </p>

        <h2 className="text-lg font-semibold text-navy">2. Acceptable use</h2>
        <p>
          Sign up only for events you intend to play, keep your contact details
          accurate, and follow the directions of hosts and the club. Don’t attempt
          to disrupt, probe, or gain unauthorized access to the Service.
        </p>

        <h2 className="text-lg font-semibold text-navy">3. Tournaments &amp; results</h2>
        <p>
          Hosts manage rosters, alternates, schedules, and scores. Placements and
          standings are recorded by {club} and may be shown to other members.
          Hosts may cancel or change events; you’ll be notified of changes that
          affect you.
        </p>

        <h2 className="text-lg font-semibold text-navy">4. Communications</h2>
        <p>
          The Service sends transactional emails (sign-in links, confirmations,
          spot offers, reminders, and results). Some categories can be turned off
          in your profile; essential messages (such as confirmations and
          cancellations) are always sent.
        </p>

        <h2 className="text-lg font-semibold text-navy">5. Privacy</h2>
        <p>
          Your information is handled as described in our{" "}
          <Link href="/privacy" className="text-royal hover:underline">
            Privacy Policy
          </Link>
          .
        </p>

        <h2 className="text-lg font-semibold text-navy">6. No warranty</h2>
        <p>
          The Service is provided “as is,” without warranties of any kind. {club}
          is not liable for missed events, scheduling errors, or any indirect or
          consequential loss arising from its use, to the extent permitted by law.
        </p>

        <h2 className="text-lg font-semibold text-navy">7. Changes &amp; contact</h2>
        <p>
          These Terms may change; continued use means you accept the updated
          version. Questions? Contact your club administrator.
        </p>

        <p className="pt-4">
          <Link href="/signin" className="text-royal hover:underline">
            ← Back to sign in
          </Link>
        </p>
      </article>
    </main>
  );
}
