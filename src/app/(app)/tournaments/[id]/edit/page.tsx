import { notFound } from "next/navigation";
import { requireHost } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/primitives";
import { getClubTimezone } from "@/lib/club";
import { utcToZonedInput } from "@/lib/timezone";
import { TournamentEditForm } from "./TournamentEditForm";

export default async function EditTournamentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireHost();
  const isAdmin = user.roles.includes("ADMIN");
  const { id } = await params;
  const t = await prisma.tournament.findUnique({ where: { id } });
  if (!t) notFound();
  const tz = await getClubTimezone();

  // Groups selectable here: active groups the host owns, plus the current group
  // (even if archived) so it stays valid in the dropdown.
  const managed = await prisma.group.findMany({
    where: {
      archived: false,
      ...(isAdmin ? {} : { managers: { some: { userId: user.id } } }),
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true },
  });
  const groups = managed.some((g) => g.id === t.groupId)
    ? managed
    : [
        ...managed,
        await prisma.group
          .findUniqueOrThrow({ where: { id: t.groupId }, select: { id: true, name: true } })
          .then((g) => ({ id: g.id, name: `${g.name} (current)` })),
      ];

  const futureInSeries = t.seriesId
    ? await prisma.tournament.count({
        where: {
          seriesId: t.seriesId,
          startsAt: { gt: t.startsAt },
          status: { notIn: ["CANCELLED", "COMPLETED"] },
        },
      })
    : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Edit tournament" description={t.title} />
      <TournamentEditForm
        id={t.id}
        timezone={tz}
        groups={groups}
        futureInSeries={futureInSeries}
        defaults={{
          groupId: t.groupId,
          title: t.title,
          startsAt: utcToZonedInput(t.startsAt, tz),
          venue: t.venue ?? "",
          address: t.address ?? "",
          courtCount: t.courtCount,
          signupOpensAt: t.signupOpensAt ? utcToZonedInput(t.signupOpensAt, tz) : "",
          signupClosesAt: t.signupClosesAt ? utcToZonedInput(t.signupClosesAt, tz) : "",
        }}
      />
    </div>
  );
}
