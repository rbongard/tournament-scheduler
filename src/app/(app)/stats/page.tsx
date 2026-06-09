import Link from "next/link";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";

interface Agg {
  userId: string;
  tournaments: number;
  wins: number;
  losses: number;
  points: number;
  firsts: number;
  podiums: number;
}

function winPct(a: Agg): number {
  const g = a.wins + a.losses;
  return g > 0 ? Math.round((a.wins / g) * 100) : 0;
}

function sortLeaderboard(rows: Agg[]): Agg[] {
  return [...rows].sort(
    (a, b) =>
      b.firsts - a.firsts ||
      b.podiums - a.podiums ||
      winPct(b) - winPct(a) ||
      b.points - a.points,
  );
}

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const user = await requireUser();
  const showArchived = (await searchParams).archived === "1";

  const groups = await prisma.group.findMany({
    orderBy: [{ archived: "asc" }, { createdAt: "desc" }],
    include: { createdBy: { select: { name: true, email: true } } },
  });
  const archivedGroups = groups.filter((g) => g.archived);
  const visibleGroups = showArchived ? groups : groups.filter((g) => !g.archived);

  // All per-player standings, tagged with their group.
  const snaps = await prisma.standingSnapshot.findMany({
    where: { userId: { not: null } },
    select: {
      userId: true,
      wins: true,
      losses: true,
      points: true,
      rank: true,
      tournament: { select: { groupId: true } },
    },
  });

  // Aggregate per group → per user.
  const perGroup = new Map<string, Map<string, Agg>>();
  for (const s of snaps) {
    if (!s.userId) continue;
    const gid = s.tournament.groupId;
    const byUser = perGroup.get(gid) ?? new Map<string, Agg>();
    const a =
      byUser.get(s.userId) ??
      { userId: s.userId, tournaments: 0, wins: 0, losses: 0, points: 0, firsts: 0, podiums: 0 };
    a.tournaments++;
    a.wins += s.wins;
    a.losses += s.losses;
    a.points += s.points;
    if (s.rank === 1) a.firsts++;
    if (s.rank <= 3) a.podiums++;
    byUser.set(s.userId, a);
    perGroup.set(gid, byUser);
  }

  // Resolve names once.
  const userIds = [...new Set(snaps.map((s) => s.userId).filter(Boolean) as string[])];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, displayName: true, email: true },
  });
  const name = new Map(users.map((u) => [u.id, playerLabel(u)]));

  const sections = visibleGroups
    .map((g) => ({ group: g, rows: sortLeaderboard([...(perGroup.get(g.id)?.values() ?? [])]) }))
    .filter((s) => s.rows.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Stats"
        description="Standings by group (season). Each group aggregates its completed tournaments."
      />

      <p className="-mt-3 text-xs text-gray-500">
        <span className="font-medium text-ink">🥇 Firsts</span> = 1st-place
        finishes ·{" "}
        <span className="font-medium text-ink">🏅 Podiums</span> = top-3 finishes
        · <span className="font-medium text-ink">Pts</span> = total match points ·{" "}
        <span className="font-medium text-ink">Events</span> = tournaments played
      </p>

      {archivedGroups.length > 0 && (
        <div className="flex justify-end">
          <Link
            href={showArchived ? "/stats" : "/stats?archived=1"}
            className="text-sm font-medium text-royal hover:underline"
          >
            {showArchived
              ? "Hide archived seasons"
              : `Show archived seasons (${archivedGroups.length})`}
          </Link>
        </div>
      )}

      {sections.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            No results yet — standings appear here once a group&apos;s tournaments
            are completed.
          </p>
        </Card>
      ) : (
        sections.map(({ group, rows }) => {
          const owner = group.createdBy?.name ?? group.createdBy?.email ?? "—";
          return (
            <Card key={group.id} className="overflow-x-auto p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/stats/${group.id}`}
                    className="font-semibold text-navy hover:underline"
                  >
                    {group.name}
                  </Link>
                  {group.archived && (
                    <Badge className="bg-gray-100 text-gray-500">Archived</Badge>
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  Owner: {owner} ·{" "}
                  <Link href={`/stats/${group.id}`} className="text-royal hover:underline">
                    tournaments →
                  </Link>
                </p>
              </div>
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                    <th className="px-4 py-2">#</th>
                    <th className="px-4 py-2">Player</th>
                    <th className="px-4 py-2 text-center" title="1st-place finishes">🥇</th>
                    <th className="px-4 py-2 text-center" title="Podium (top-3) finishes">🏅</th>
                    <th className="px-4 py-2 text-center">Win %</th>
                    <th className="px-4 py-2 text-center">W-L</th>
                    <th className="px-4 py-2 text-center" title="Total match points">Pts</th>
                    <th className="px-4 py-2 text-center" title="Tournaments played">Events</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a, i) => (
                    <tr
                      key={a.userId}
                      className={`border-b border-gray-100 last:border-0 ${
                        a.userId === user.id ? "bg-royal/5" : ""
                      }`}
                    >
                      <td className="px-4 py-1.5 text-gray-500">{i + 1}</td>
                      <td className="px-4 py-1.5 text-ink">
                        <Link
                          href={`/stats/${group.id}/${a.userId}`}
                          className="text-royal hover:underline"
                        >
                          {name.get(a.userId)}
                        </Link>
                      </td>
                      <td className="px-4 py-1.5 text-center">{a.firsts}</td>
                      <td className="px-4 py-1.5 text-center">{a.podiums}</td>
                      <td className="px-4 py-1.5 text-center">{winPct(a)}%</td>
                      <td className="px-4 py-1.5 text-center">{a.wins}-{a.losses}</td>
                      <td className="px-4 py-1.5 text-center font-medium text-ink">{a.points}</td>
                      <td className="px-4 py-1.5 text-center text-gray-500">{a.tournaments}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          );
        })
      )}
    </div>
  );
}
