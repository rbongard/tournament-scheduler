import Link from "next/link";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import {
  MemberForm,
  SendInviteButton,
  MemberControls,
  RevokeButton,
  ChangeMemberEmail,
  ChangeMemberDisplayName,
  DeleteMemberButton,
} from "./MembersUI";

export default async function MembersPage() {
  const admin = await requireAdmin();

  const [members, invites, snapshotOwners] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        _count: {
          select: {
            registrations: true,
            hostedTournaments: true,
            scorekeeperFor: true,
            managedGroups: true,
            createdTournaments: true,
            createdTemplates: true,
            createdGroups: true,
          },
        },
      },
    }),
    prisma.invitation.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
    }),
    // StandingSnapshot.userId is a loose string (no FK), so count it separately.
    prisma.standingSnapshot.findMany({
      where: { userId: { not: null } },
      distinct: ["userId"],
      select: { userId: true },
    }),
  ]);
  const hasSnapshot = new Set(snapshotOwners.map((s) => s.userId));

  // A member with no history (results, signups, hosting, ownership) is deletable.
  const isDeletable = (m: (typeof members)[number]) =>
    m.id !== admin.id &&
    !hasSnapshot.has(m.id) &&
    Object.values(m._count).every((n) => n === 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members"
        description="Invite players and manage roles & access."
      />

      <MemberForm />

      <p className="text-sm text-gray-500">
        Pre-seeded a member with past results to enter?{" "}
        <Link href="/import" className="font-medium text-royal hover:underline">
          Import past results →
        </Link>
      </p>

      {invites.length > 0 && (
        <Card>
          <h2 className="font-semibold text-navy">
            Pending invitations ({invites.length})
          </h2>
          <ul className="mt-3 divide-y divide-gray-100">
            {invites.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center justify-between py-2 text-sm"
              >
                <span>
                  {inv.email}
                  <span className="ml-2 text-xs text-gray-400">
                    {inv.roles.join(", ")} · expires{" "}
                    {inv.expiresAt.toLocaleDateString()}
                  </span>
                </span>
                <RevokeButton id={inv.id} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-navy">
          Members ({members.length})
        </h2>
        <div className="mt-3 flex flex-col divide-y divide-gray-100">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="text-sm">
                <span className="font-medium text-ink">
                  {m.name ?? "(no name)"}
                </span>{" "}
                {m.displayName && (
                  <span className="text-gray-500">“{m.displayName}” · </span>
                )}
                <span className="text-gray-500">{m.email}</span>
                {m.status === "DISABLED" && (
                  <Badge className="ml-2 bg-red-100 text-red-700">disabled</Badge>
                )}
                {m.status === "PROVISIONAL" && (
                  <Badge className="ml-2 bg-slate-100 text-slate-600">
                    provisional · not invited
                  </Badge>
                )}
                {m.status === "INVITED" && (
                  <Badge className="ml-2 bg-amber-100 text-amber-700">
                    invited · not signed in
                  </Badge>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <ChangeMemberEmail id={m.id} />
                  <ChangeMemberDisplayName id={m.id} current={m.displayName} />
                  {m.status === "PROVISIONAL" && <SendInviteButton id={m.id} />}
                  {m.status === "INVITED" && <SendInviteButton id={m.id} resend />}
                  {isDeletable(m) && (
                    <DeleteMemberButton id={m.id} label={m.name ?? m.email} />
                  )}
                </div>
              </div>
              <MemberControls
                id={m.id}
                roles={m.roles}
                disabled={m.status === "DISABLED"}
                isSelf={m.id === admin.id}
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
