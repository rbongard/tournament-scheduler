import Link from "next/link";
import { requireHost } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import {
  NewGroupForm,
  RenameGroup,
  ArchiveToggle,
  DeleteGroupButton,
  GroupCoOwnerManager,
} from "./GroupControls";

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const user = await requireHost();
  const isAdmin = user.roles.includes("ADMIN");
  const showArchived = (await searchParams).archived === "1";

  // Groups the user manages (admins see all).
  const groups = await prisma.group.findMany({
    where: isAdmin ? {} : { managers: { some: { userId: user.id } } },
    orderBy: [{ archived: "asc" }, { createdAt: "desc" }],
    include: {
      createdBy: { select: { name: true, email: true } },
      managers: { include: { user: { select: { id: true, name: true, email: true } } } },
      _count: { select: { tournaments: true } },
    },
  });

  // Eligible co-owners: any host/admin who isn't disabled — includes pre-seeded
  // and invited-but-not-yet-signed-in members so seasons can be set up early.
  const hostPool = await prisma.user.findMany({
    where: { status: { not: "DISABLED" }, roles: { hasSome: ["HOST", "ADMIN"] } },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });

  const active = groups.filter((g) => !g.archived);
  const archived = groups.filter((g) => g.archived);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Groups"
        description="Seasons that tournaments belong to. Standings aggregate per group."
      />

      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold text-navy">New group</h2>
        <NewGroupForm />
      </Card>

      {active.length === 0 ? (
        <p className="text-sm text-gray-600">
          You don&apos;t own any groups yet. Create one above — then you can
          assign tournaments to it.
        </p>
      ) : (
        active.map((g) => (
          <GroupCard key={g.id} group={g} hostPool={hostPool} />
        ))
      )}

      {archived.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-t border-gray-200 pt-4">
            <h2 className="font-semibold text-gray-500">
              Archived ({archived.length})
            </h2>
            <Link
              href={showArchived ? "/groups" : "/groups?archived=1"}
              className="text-sm font-medium text-royal hover:underline"
            >
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
          </div>
          {showArchived &&
            archived.map((g) => <GroupCard key={g.id} group={g} hostPool={hostPool} />)}
        </div>
      )}
    </div>
  );
}

type GroupWithRels = {
  id: string;
  name: string;
  archived: boolean;
  createdBy: { name: string | null; email: string } | null;
  managers: { userId: string; user: { id: string; name: string | null; email: string } }[];
  _count: { tournaments: number };
};

function GroupCard({
  group,
  hostPool,
}: {
  group: GroupWithRels;
  hostPool: { id: string; name: string | null; email: string }[];
}) {
  const ownerName = group.createdBy?.name ?? group.createdBy?.email ?? "—";
  const managerIds = new Set(group.managers.map((m) => m.userId));
  const current = group.managers.map((m) => ({
    id: m.userId,
    label: m.user.name ?? m.user.email,
  }));
  const candidates = hostPool
    .filter((u) => !managerIds.has(u.id))
    .map((u) => ({ id: u.id, label: u.name ?? u.email }));

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-navy">{group.name}</h3>
            {group.archived && <Badge className="bg-gray-100 text-gray-500">Archived</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-gray-500">
            Owner: {ownerName} · {group._count.tournaments} tournament
            {group._count.tournaments === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <RenameGroup id={group.id} name={group.name} />
          <ArchiveToggle id={group.id} archived={group.archived} />
          {group._count.tournaments === 0 && <DeleteGroupButton id={group.id} />}
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-ink">Owners</p>
        <GroupCoOwnerManager groupId={group.id} current={current} candidates={candidates} />
      </div>
    </Card>
  );
}
