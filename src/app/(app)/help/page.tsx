import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { Card, PageHeader } from "@/components/ui/primitives";

export const metadata = { title: "Help" };

function QA({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-medium text-ink">{q}</h3>
      <div className="mt-1 text-sm text-gray-600">{children}</div>
    </div>
  );
}

export default async function HelpPage() {
  const user = await requireUser();
  const isHost = user.roles.includes("HOST") || user.roles.includes("ADMIN");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Help" description="Quick answers for getting things done." />

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">For players</h2>

        <QA q="How do I sign in?">
          It’s invite-only. Enter your invited email on the sign-in page and we
          email you a one-time link — no password. You can also use Google if your
          invited email is a Google account.
        </QA>

        <QA q="How do I sign up for a tournament?">
          Open <Link href="/tournaments" className="text-royal hover:underline">Tournaments</Link>,
          pick one that’s open for signup, and tap <strong>Sign up</strong>. If the
          confirmed spots are full you’ll join as an <strong>alternate</strong> or on
          the <strong>waitlist</strong>.
        </QA>

        <QA q="What are alternates and the waitlist?">
          Alternates are next in line for a confirmed spot; the waitlist is behind
          them. If a confirmed player drops out, the open spot is offered to the
          first alternate for a limited time — accept it from the tournament page
          (or by the link in the email) before it passes to the next person.
        </QA>

        <QA q="How do I withdraw?">
          On the tournament page use <strong>Withdraw</strong> while signups are
          open. Close to start time, withdrawals are locked — contact a host.
        </QA>

        <QA q="Where do I see results and standings?">
          Each completed tournament shows final standings on its page. Season
          standings (and your record per group) are on{" "}
          <Link href="/stats" className="text-royal hover:underline">Stats</Link> —
          click a player to see their tournament-by-tournament breakdown and how
          ties were decided.
        </QA>

        <QA q="How do I update my details or email?">
          Use the menu (top-right) →{" "}
          <Link href="/profile" className="text-royal hover:underline">Profile</Link>{" "}
          to set your name, skill level, and notifications, or to change your
          sign-in email (we’ll email a confirmation link to the new address).
        </QA>
      </Card>

      {isHost && (
        <Card className="flex flex-col gap-4">
          <h2 className="font-semibold text-navy">For hosts</h2>

          <QA q="Creating a tournament">
            Every tournament belongs to a <strong>group</strong> (season). Create a
            group under <Link href="/groups" className="text-royal hover:underline">Groups</Link>,
            then <strong>Tournaments → New</strong>, choose a template and group,
            and <strong>Publish</strong> when you’re ready for signups.
          </QA>

          <QA q="Managing the roster">
            On a tournament page you can drag players between Confirmed / Alternate
            / Waitlist (or use the buttons), reorder the confirmed list (that’s the
            rotation order), and add or remove players. Removing a confirmed player
            from a locked tournament reopens the spot and re-locks once it’s filled.
          </QA>

          <QA q="Locking, scoring, and completing">
            <strong>Lock &amp; generate schedule</strong> once enough players are
            confirmed (it’s greyed out until then). Enter scores on the tournament
            page — or deputize a <strong>scorekeeper</strong>. When every match is
            scored, <strong>Complete</strong> publishes the results.
          </QA>

          <QA q="Co-hosts and group co-owners">
            Add a co-host on a tournament to share its management, or a co-owner on
            a group to share the season. Admins can manage everything.
          </QA>
        </Card>
      )}

      <p className="text-xs text-gray-500">
        Still stuck? Contact your club administrator.
      </p>
    </div>
  );
}
