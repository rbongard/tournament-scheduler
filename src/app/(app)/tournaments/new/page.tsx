import Link from "next/link";
import { requireHost } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader } from "@/components/ui/primitives";
import { getClubTimezone } from "@/lib/club";
import { TournamentForm } from "../TournamentForm";

export default async function NewTournamentPage() {
  const user = await requireHost();
  const isAdmin = user.roles.includes("ADMIN");
  const [templates, groups, timezone] = await Promise.all([
    prisma.tournamentTemplate.findMany({
      where: { archived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, minPlayers: true, maxPlayers: true, courtCount: true },
    }),
    // Active groups the host can assign to (admins: all active).
    prisma.group.findMany({
      where: {
        archived: false,
        ...(isAdmin ? {} : { managers: { some: { userId: user.id } } }),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    }),
    getClubTimezone(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New tournament" description="Schedule a tournament from a template." />
      {templates.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            You need a template first.{" "}
            <Link href="/templates/new" className="text-royal hover:underline">
              Create one →
            </Link>
          </p>
        </Card>
      ) : groups.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            Every tournament belongs to a group (season). You don&apos;t own one
            yet —{" "}
            <Link href="/groups" className="text-royal hover:underline">
              create a group →
            </Link>
          </p>
        </Card>
      ) : (
        <TournamentForm templates={templates} groups={groups} timezone={timezone} />
      )}
    </div>
  );
}
