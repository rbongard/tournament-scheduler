import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import { Card, PageHeader } from "@/components/ui/primitives";
import { getClubTimezone, getSport, sportMeta } from "@/lib/club";
import { formatInZone } from "@/lib/timezone";
import { TournamentResultCard, type ResultSnap } from "../../TournamentResult";

export default async function PlayerSeasonPage({
  params,
}: {
  params: Promise<{ groupId: string; userId: string }>;
}) {
  await requireUser();
  const { groupId, userId } = await params;
  const tz = await getClubTimezone();
  const scoreUnit = sportMeta(await getSport()).scoreUnit;

  const [group, player] = await Promise.all([
    prisma.group.findUnique({ where: { id: groupId }, select: { name: true } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, displayName: true, email: true },
    }),
  ]);
  if (!group || !player) notFound();
  const playerName = playerLabel(player);

  // Tournaments in this group the player has a result in (newest first).
  const mySnaps = await prisma.standingSnapshot.findMany({
    where: { userId, tournament: { groupId } },
    select: {
      tournamentId: true,
      tournament: {
        select: { id: true, title: true, startsAt: true, template: { select: { tieBreakers: true } } },
      },
    },
    orderBy: { tournament: { startsAt: "desc" } },
  });
  const tournamentIds = mySnaps.map((s) => s.tournamentId);

  const allSnaps = await prisma.standingSnapshot.findMany({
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
  for (const s of allSnaps) {
    const list = byTournament.get(s.tournamentId) ?? [];
    list.push(s);
    byTournament.set(s.tournamentId, list);
  }

  const ids = [...new Set(allSnaps.map((s) => s.userId).filter(Boolean) as string[])];
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, displayName: true, email: true },
  });
  const nameOf = new Map(users.map((u) => [u.id, playerLabel(u)]));

  return (
    <div className="flex flex-col gap-6">
      <Link href={`/stats/${groupId}`} className="-mb-2 w-fit text-sm text-royal hover:underline">
        ← {group.name}
      </Link>
      <PageHeader title={playerName} description={`${group.name} — season summary`} />

      {mySnaps.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">No completed tournaments in this group.</p>
        </Card>
      ) : (
        mySnaps.map((ms) => (
          <TournamentResultCard
            key={ms.tournament.id}
            scoreUnit={scoreUnit}
            title={ms.tournament.title}
            href={`/tournaments/${ms.tournament.id}`}
            dateText={formatInZone(ms.tournament.startsAt, tz, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
            standings={byTournament.get(ms.tournamentId) ?? []}
            nameOf={nameOf}
            tieBreakers={ms.tournament.template.tieBreakers}
            highlightUserId={userId}
          />
        ))
      )}
    </div>
  );
}
