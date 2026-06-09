import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader, Button } from "@/components/ui/primitives";
import { getClubTimezone } from "@/lib/club";
import { isSignupOpen, signupClosedReason } from "@/domain/tournaments/lifecycle";
import { TournamentRow } from "./TournamentRow";
import { tournamentDisplay } from "./status";
import { AutoRefresh } from "@/components/AutoRefresh";

export default async function TournamentsPage() {
  const user = await requireUser();
  const isHost = user.roles.includes("HOST") || user.roles.includes("ADMIN");
  const tz = await getClubTimezone();
  const now = new Date();

  const tournaments = await prisma.tournament.findMany({
    // Imported back-data lives in Stats, not the active list. Players don't see
    // drafts; hosts see everything else.
    where: { imported: false, ...(isHost ? {} : { status: { not: "DRAFT" } }) },
    orderBy: { startsAt: "asc" },
    include: {
      _count: { select: { registrations: { where: { status: "CONFIRMED" } } } },
      registrations: { where: { userId: user.id }, select: { status: true } },
    },
  });

  type Row = (typeof tournaments)[number];
  const open: Row[] = [];
  const upcoming: Row[] = [];
  const past: Row[] = [];

  for (const t of tournaments) {
    const isPast =
      t.status === "COMPLETED" || t.status === "CANCELLED" || t.startsAt < now;
    if (isPast) past.push(t);
    else if (isSignupOpen(t, now)) open.push(t);
    else upcoming.push(t);
  }
  past.reverse(); // most recent first

  const detailOpen = (t: Row) => {
    const left = t.capacity - t._count.registrations;
    return left > 0
      ? `${left} spot${left === 1 ? "" : "s"} left`
      : "full → waitlist";
  };
  const detailUpcoming = (t: Row) => {
    if (t.signupOpensAt && t.signupOpensAt > now) return signupClosedReason(t, now) ?? "";
    return `${t._count.registrations}/${t.capacity} confirmed`;
  };

  return (
    <div className="flex flex-col gap-8">
      <AutoRefresh />
      <PageHeader
        title="Tournaments"
        description="Browse the schedule and sign up."
        action={
          isHost ? (
            <Link href="/tournaments/new">
              <Button>New tournament</Button>
            </Link>
          ) : undefined
        }
      />

      {tournaments.length === 0 && (
        <Card>
          <p className="text-sm text-gray-600">No tournaments yet.</p>
        </Card>
      )}

      <Section title="Open for signup" count={open.length}>
        {open.map((t) => (
          <TournamentRow
            key={t.id}
            id={t.id}
            title={t.title}
            startsAt={t.startsAt}
            venue={t.venue}
            mine={t.registrations[0]?.status}
            detail={detailOpen(t)}
            tz={tz}
          />
        ))}
      </Section>

      <Section title="Upcoming" count={upcoming.length}>
        {upcoming.map((t) => (
          <TournamentRow
            key={t.id}
            id={t.id}
            title={t.title}
            startsAt={t.startsAt}
            venue={t.venue}
            badge={tournamentDisplay(t, now)}
            mine={t.registrations[0]?.status}
            detail={detailUpcoming(t)}
            tz={tz}
          />
        ))}
      </Section>

      {past.length > 0 && (
        <details className="flex flex-col gap-3">
          <summary className="cursor-pointer text-sm font-semibold text-navy">
            Past ({past.length})
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {past.map((t) => (
              <TournamentRow
                key={t.id}
                id={t.id}
                title={t.title}
                startsAt={t.startsAt}
                venue={t.venue}
                badge={tournamentDisplay(t, now)}
                mine={t.registrations[0]?.status}
                tz={tz}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
        {title} {count > 0 && <span className="text-gray-400">({count})</span>}
      </h2>
      {count === 0 ? (
        <p className="text-sm text-gray-400">Nothing here right now.</p>
      ) : (
        children
      )}
    </section>
  );
}
