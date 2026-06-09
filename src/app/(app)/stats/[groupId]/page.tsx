import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import { Card, PageHeader } from "@/components/ui/primitives";
import { getClubTimezone, getSport, sportMeta } from "@/lib/club";
import { formatInZone } from "@/lib/timezone";
import { TournamentResultCard, type ResultSnap } from "../TournamentResult";

export default async function GroupResultsPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  await requireUser();
  const { groupId } = await params;
  const tz = await getClubTimezone();
  const scoreUnit = sportMeta(await getSport()).scoreUnit;

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { name: true, createdBy: { select: { name: true, email: true } } },
  });
  if (!group) notFound();
  const owner = group.createdBy?.name ?? group.createdBy?.email ?? "—";

  // Completed tournaments in this group that have results, newest first.
  const tournaments = await prisma.tournament.findMany({
    where: { groupId, standings: { some: {} } },
    orderBy: { startsAt: "desc" },
    select: { id: true, title: true, startsAt: true, template: { select: { tieBreakers: true } } },
  });
  const tournamentIds = tournaments.map((t) => t.id);

  const snaps = await prisma.standingSnapshot.findMany({
    where: { tournamentId: { in: tournamentIds } },
    select: {
      tournamentId: true,
      userId: true,
      rank: true,
      points: true,
      wins: true,
      losses: true,
      pointsFor: true,
      pointsAgainst: true,
    },
  });
  const byTournament = new Map<string, ResultSnap[]>();
  for (const s of snaps) {
    const list = byTournament.get(s.tournamentId) ?? [];
    list.push(s);
    byTournament.set(s.tournamentId, list);
  }

  const ids = [...new Set(snaps.map((s) => s.userId).filter(Boolean) as string[])];
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, displayName: true, email: true },
  });
  const nameOf = new Map(users.map((u) => [u.id, playerLabel(u)]));

  return (
    <div className="flex flex-col gap-6">
      <Link href="/stats" className="-mb-2 w-fit text-sm text-royal hover:underline">
        ← All stats
      </Link>
      <PageHeader
        title={group.name}
        description={`Owner: ${owner} · ${tournaments.length} tournament${
          tournaments.length === 1 ? "" : "s"
        } with results`}
      />

      {tournaments.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            No completed tournaments in this group yet.
          </p>
        </Card>
      ) : (
        tournaments.map((t) => (
          <TournamentResultCard
            key={t.id}
            scoreUnit={scoreUnit}
            title={t.title}
            href={`/tournaments/${t.id}`}
            dateText={formatInZone(t.startsAt, tz, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
            standings={byTournament.get(t.id) ?? []}
            nameOf={nameOf}
            tieBreakers={t.template.tieBreakers}
          />
        ))
      )}
    </div>
  );
}
