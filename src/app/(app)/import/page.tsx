import Link from "next/link";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card } from "@/components/ui/primitives";
import { getClubTimezone } from "@/lib/club";
import { formatInZone } from "@/lib/timezone";
import { ImportForm } from "./ImportForm";

export const metadata = { title: "Import past results" };

export default async function ImportPage() {
  await requireAdmin();
  const tz = await getClubTimezone();

  const [groups, members, recent] = await Promise.all([
    prisma.group.findMany({
      where: { archived: false },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: { status: { not: "DISABLED" } },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, displayName: true, email: true },
    }),
    prisma.tournament.findMany({
      where: { imported: true },
      orderBy: { startsAt: "desc" },
      take: 15,
      select: {
        id: true,
        title: true,
        startsAt: true,
        group: { select: { name: true } },
        _count: { select: { standings: true } },
      },
    }),
  ]);

  const memberOptions = members.map((m) => ({
    id: m.id,
    label: `${m.name ?? m.email}${m.displayName ? ` (${m.displayName})` : ""}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Import past results"
        description="Record a pre-system tournament as final standings. It flows into Stats automatically."
      />

      {groups.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            Create a <Link href="/groups" className="text-royal hover:underline">group/season</Link>{" "}
            first — imported tournaments belong to one.
          </p>
        </Card>
      ) : (
        <ImportForm groups={groups} members={memberOptions} />
      )}

      {recent.length > 0 && (
        <Card>
          <h2 className="font-semibold text-navy">Recently imported</h2>
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2">
                <span>
                  {t.title}
                  <span className="ml-2 text-xs text-gray-400">
                    {t.group.name} · {formatInZone(t.startsAt, tz, { year: "numeric", month: "short", day: "numeric" })} · {t._count.standings} players
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
