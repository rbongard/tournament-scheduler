import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader } from "@/components/ui/primitives";
import { whenText } from "@/lib/tournaments";
import { getClubTimezone } from "@/lib/club";
import { isSignupOpen } from "@/domain/tournaments/lifecycle";
import { TournamentRow } from "../tournaments/TournamentRow";
import { AutoRefresh } from "@/components/AutoRefresh";

export default async function DashboardPage() {
  const user = await requireUser();
  const isHost = user.roles.includes("HOST") || user.roles.includes("ADMIN");
  const tz = await getClubTimezone();
  const now = new Date();

  const [offers, myRegs, candidates] = await Promise.all([
    // Pending spot offers awaiting my response.
    prisma.alternateOffer.findMany({
      where: {
        status: "PENDING",
        expiresAt: { gt: now },
        registration: { userId: user.id },
      },
      include: { tournament: true },
      orderBy: { expiresAt: "asc" },
    }),
    // Tournaments I'm registered for, upcoming.
    prisma.registration.findMany({
      where: {
        userId: user.id,
        status: { in: ["CONFIRMED", "ALTERNATE", "WAITLIST"] },
        tournament: { startsAt: { gte: now }, status: { not: "CANCELLED" } },
      },
      include: { tournament: true },
      orderBy: { tournament: { startsAt: "asc" } },
    }),
    // Candidates for "spots open for you" — filtered to truly-open + not-mine below.
    prisma.tournament.findMany({
      where: { status: { in: ["OPEN", "FULL"] }, startsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      include: {
        _count: { select: { registrations: { where: { status: "CONFIRMED" } } } },
        registrations: { where: { userId: user.id }, select: { status: true } },
      },
    }),
  ]);

  const activeMine = new Set(["CONFIRMED", "ALTERNATE", "WAITLIST"]);
  const openForMe = candidates
    .filter((t) => isSignupOpen(t, now))
    .filter((t) => !activeMine.has(t.registrations[0]?.status ?? ""))
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-8">
      <AutoRefresh />
      <PageHeader
        title={`Welcome, ${user.name ?? user.email}`}
        description="Here's what needs you."
      />

      {/* Action: pending spot offers */}
      {offers.length > 0 && (
        <section className="flex flex-col gap-3">
          {offers.map((o) => (
            <Link key={o.id} href={`/tournaments/${o.tournamentId}`}>
              <Card className="border-2 border-gold bg-amber-50 transition hover:border-gold-dark">
                <p className="font-semibold text-navy">
                  ⏳ A spot opened in {o.tournament.title}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  Accept before {whenText(o.expiresAt, tz)} — tap to respond →
                </p>
              </Card>
            </Link>
          ))}
        </section>
      )}

      {/* My tournaments */}
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          My tournaments
        </h2>
        {myRegs.length === 0 ? (
          <Card>
            <p className="text-sm text-gray-600">
              You haven&apos;t signed up for anything yet.{" "}
              <Link href="/tournaments" className="text-royal hover:underline">
                Browse tournaments →
              </Link>
            </p>
          </Card>
        ) : (
          myRegs.map((r) => (
            <TournamentRow
              key={r.id}
              id={r.tournamentId}
              title={r.tournament.title}
              startsAt={r.tournament.startsAt}
              venue={r.tournament.venue}
              mine={r.status}
              tz={tz}
            />
          ))
        )}
      </section>

      {/* Spots open for you */}
      {openForMe.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
              Spots open for you
            </h2>
            <Link href="/tournaments" className="text-sm text-royal hover:underline">
              All tournaments →
            </Link>
          </div>
          {openForMe.map((t) => {
            const left = t.capacity - t._count.registrations;
            return (
              <TournamentRow
                key={t.id}
                id={t.id}
                title={t.title}
                startsAt={t.startsAt}
                venue={t.venue}
                detail={left > 0 ? `${left} spot${left === 1 ? "" : "s"} left` : "join the waitlist"}
                tz={tz}
              />
            );
          })}
        </section>
      )}

      {isHost && (
        <p className="text-sm text-gray-500">
          Host?{" "}
          <Link href="/tournaments/new" className="text-royal hover:underline">
            Create a tournament →
          </Link>
        </p>
      )}
    </div>
  );
}
