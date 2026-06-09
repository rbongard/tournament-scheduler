import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { playerLabel } from "@/lib/user";
import { Card, PageHeader, Badge } from "@/components/ui/primitives";
import { whenText } from "@/lib/tournaments";
import { getClubTimezone, getSport, sportMeta } from "@/lib/club";
import { getScheduleView } from "@/lib/schedule";
import { getStandings, canScore } from "@/lib/scoring";
import {
  isSignupOpen,
  signupClosedReason,
  canTransition,
} from "@/domain/tournaments/lifecycle";
import { isActive } from "@/domain/tournaments/roster";
import { formatMinPlayers } from "@/domain/format/engine";
import { tournamentDisplay } from "../status";
import {
  SignUpButton,
  WithdrawButton,
  PublishButton,
  CancelButton,
  RemovePlayerButton,
  AddPlayer,
  OfferBanner,
  LockButton,
  UnlockButton,
  ReorderControls,
  PublishSeriesButton,
  CancelSeriesButton,
  DeleteTournamentButton,
  CompleteButton,
  ScorekeeperManager,
  CoHostManager,
  MovePlayerControls,
} from "./RosterActions";
import { MatchScores } from "./MatchScores";
import { AutoRefresh } from "@/components/AutoRefresh";
import { RosterBoard } from "./RosterBoard";

export default async function TournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  // Global host role: can VIEW any tournament (incl. drafts) read-only.
  const isGlobalHost = user.roles.includes("HOST") || user.roles.includes("ADMIN");
  const tz = await getClubTimezone();
  const scoreUnit = sportMeta(await getSport()).scoreUnit;
  const { id } = await params;

  const t = await prisma.tournament.findUnique({
    where: { id },
    include: {
      template: true,
      group: { select: { name: true, archived: true } },
      hosts: { include: { user: { select: { id: true, name: true, displayName: true, email: true } } } },
      registrations: {
        include: {
          user: {
            select: { id: true, name: true, displayName: true, email: true, skillLevel: true },
          },
        },
      },
    },
  });
  if (!t) notFound();
  if (t.status === "DRAFT" && !isGlobalHost) notFound();

  // Owner-scoped management: admins, or an assigned (co-)host of THIS tournament.
  const isHost =
    user.roles.includes("ADMIN") || t.hosts.some((h) => h.userId === user.id);

  const active = t.registrations.filter((r) => isActive(r.status));
  const confirmed = active
    .filter((r) => r.status === "CONFIRMED")
    .sort((a, b) => {
      const sa = a.seed ?? Number.MAX_SAFE_INTEGER;
      const sb = b.seed ?? Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return (a.confirmedAt?.getTime() ?? 0) - (b.confirmedAt?.getTime() ?? 0);
    });
  // Host can arrange the seed order (which drives the rotation) before/after lock.
  const canReorder =
    isHost && ["OPEN", "FULL", "LOCKED"].includes(t.status) && confirmed.length > 1;
  // Host can rearrange the roster (drag board) while OPEN/FULL or LOCKED. Moving
  // players while LOCKED regenerates / unlocks the schedule as needed.
  const canMove =
    isHost && ["OPEN", "FULL", "LOCKED"].includes(t.status);
  // Removing a player is never allowed once results are final.
  const canRemove =
    isHost && t.status !== "COMPLETED" && t.status !== "CANCELLED";
  const hasConfirmedVacancy = confirmed.length < t.capacity;
  const alternates = active
    .filter((r) => r.status === "ALTERNATE")
    .sort((a, b) => (a.alternateIndex ?? 0) - (b.alternateIndex ?? 0));
  const waitlist = active
    .filter((r) => r.status === "WAITLIST")
    .sort((a, b) => (a.waitlistOrder ?? 0) - (b.waitlistOrder ?? 0));

  const myReg = t.registrations.find((r) => r.userId === user.id);
  const iAmActive = myReg ? isActive(myReg.status) : false;
  const signupOpen = isSignupOpen(t);

  const myOffer = await prisma.alternateOffer.findFirst({
    where: {
      tournamentId: t.id,
      status: "PENDING",
      expiresAt: { gt: new Date() },
      registration: { userId: user.id },
    },
    select: { id: true, expiresAt: true },
  });

  const schedule = await getScheduleView(t.id);

  // Scoring context.
  const isLive = ["LOCKED", "IN_PROGRESS", "COMPLETED"].includes(t.status);
  const iCanScore = await canScore(user, t.id);
  const scoringOpen =
    iCanScore && (t.status === "LOCKED" || t.status === "IN_PROGRESS");
  const standings = isLive ? await getStandings(t.id) : null;
  const allScored =
    standings != null &&
    standings.matchesTotal > 0 &&
    standings.matchesScored === standings.matchesTotal;

  // Co-hosts (manage this tournament alongside the creator).
  const hosts = t.hosts.map((h) => ({
    id: h.userId,
    label: playerLabel(h.user),
  }));
  let coHostCandidates: { id: string; label: string }[] = [];
  const manageable = t.status !== "COMPLETED" && t.status !== "CANCELLED";
  if (isHost && manageable) {
    const hostIds = t.hosts.map((h) => h.userId);
    const members = await prisma.user.findMany({
      where: { status: "ACTIVE", id: { notIn: hostIds } },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
    coHostCandidates = members.map((m) => ({ id: m.id, label: m.name ?? m.email }));
  }

  let scorekeepers: { id: string; label: string }[] = [];
  let scorekeeperCandidates: { id: string; label: string }[] = [];
  if (isHost && (t.status === "LOCKED" || t.status === "IN_PROGRESS")) {
    const sk = await prisma.tournamentScorekeeper.findMany({
      where: { tournamentId: t.id },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    scorekeepers = sk.map((s) => ({ id: s.userId, label: s.user.name ?? s.user.email }));
    const skIds = new Set(sk.map((s) => s.userId));
    scorekeeperCandidates = t.registrations
      .filter((r) => r.status === "CONFIRMED" && !skIds.has(r.userId))
      .map((r) => ({ id: r.userId, label: r.user.name ?? r.user.email }));
  }

  // Recurring-series context (host actions across all instances).
  const now = new Date();

  // Lock readiness: needs enough confirmed players, and signups must have opened.
  // (Hosts may still add players to a not-yet-open tournament — only locking waits.)
  const minToLock = Math.max(
    formatMinPlayers(t.template.formatType),
    t.template.minPlayers,
  );
  const beforeSignupOpens = Boolean(t.signupOpensAt && now < t.signupOpensAt);
  const lockReason = beforeSignupOpens
    ? "Signups haven't opened yet."
    : confirmed.length < minToLock
      ? `Need at least ${minToLock} confirmed players (have ${confirmed.length}).`
      : undefined;
  const series =
    isHost && t.seriesId
      ? {
          total: await prisma.tournament.count({ where: { seriesId: t.seriesId } }),
          drafts: await prisma.tournament.count({
            where: { seriesId: t.seriesId, status: "DRAFT" },
          }),
          remaining: await prisma.tournament.count({
            where: {
              seriesId: t.seriesId,
              startsAt: { gte: now },
              status: { in: ["DRAFT", "OPEN", "FULL", "LOCKED", "IN_PROGRESS"] },
            },
          }),
        }
      : null;

  const playerName = (r: {
    user: { name: string | null; displayName: string | null; email: string };
  }) => playerLabel(r.user);

  let candidates: { id: string; label: string }[] = [];
  if (isHost) {
    const activeUserIds = active.map((r) => r.userId);
    const members = await prisma.user.findMany({
      where: { status: "ACTIVE", id: { notIn: activeUserIds } },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
    candidates = members.map((m) => ({ id: m.id, label: m.name ?? m.email }));
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Live updates for everyone viewing — paused on completed/cancelled. */}
      {t.status !== "COMPLETED" && t.status !== "CANCELLED" && <AutoRefresh />}
      <Link
        href="/tournaments"
        className="-mb-2 w-fit text-sm text-royal hover:underline"
      >
        ← All tournaments
      </Link>
      <PageHeader
        title={t.title}
        description={`${whenText(t.startsAt, tz)}${t.venue ? ` · ${t.venue}` : ""}`}
        action={(() => {
          const d = tournamentDisplay(t);
          return <Badge className={d.className}>{d.label}</Badge>;
        })()}
      />

      <p className="-mt-3 text-sm text-gray-500">
        Group: <span className="font-medium text-ink">{t.group.name}</span>
        {hosts.length > 0 && <> · Hosted by {hosts.map((h) => h.label).join(", ")}</>}
      </p>

      {t.status === "CANCELLED" && t.cancelReason && (
        <p className="-mt-3 text-sm font-medium text-red-600">
          Cancelled — {t.cancelReason}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3 text-sm">
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-400">Format</p>
          <p className="mt-1 text-ink">
            {t.template.partnerCycles}× cycle · to {t.template.gameTo} ·{" "}
            {t.template.minPlayers}–{t.template.maxPlayers} players
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-400">Roster</p>
          <p className="mt-1 text-ink">
            {confirmed.length}/{t.capacity} confirmed · {alternates.length}/
            {t.alternateSlots} alt · {waitlist.length} waitlist
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-400">Signup</p>
          <p className="mt-1 text-ink">
            {signupOpen ? "Open now" : (signupClosedReason(t) ?? "Closed")}
          </p>
          {(t.signupOpensAt || t.signupClosesAt) && (
            <p className="mt-1 text-xs text-gray-400">
              {t.signupOpensAt ? `opens ${whenText(t.signupOpensAt, tz)}` : ""}
              {t.signupClosesAt ? ` · closes ${whenText(t.signupClosesAt, tz)}` : ""}
            </p>
          )}
        </Card>
      </div>

      {/* Pending alternate offer for the current user */}
      {myOffer && (
        <OfferBanner
          offerId={myOffer.id}
          expiresLabel={whenText(myOffer.expiresAt, tz)}
        />
      )}

      {/* Player action (only while the tournament is live and joinable) */}
      {t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
        <Card className="flex flex-col gap-3">
          {iAmActive ? (
            <>
              <p className="text-sm">
                You&apos;re{" "}
                <strong className="text-royal">{myReg!.status.toLowerCase()}</strong>
                {myReg!.status === "ALTERNATE" && myReg!.alternateIndex
                  ? ` (#${myReg!.alternateIndex})`
                  : ""}
                {myReg!.status === "WAITLIST" && myReg!.waitlistOrder
                  ? ` (#${myReg!.waitlistOrder})`
                  : ""}
                .
              </p>
              {t.status === "OPEN" || t.status === "FULL" ? (
                <WithdrawButton tournamentId={t.id} />
              ) : (
                <p className="text-xs text-gray-500">
                  The roster is locked — contact a host to make changes.
                </p>
              )}
            </>
          ) : (
            <SignUpButton
              tournamentId={t.id}
              disabled={!signupOpen}
              reason={signupClosedReason(t)}
            />
          )}
        </Card>
      )}

      {/* Roster — drag-and-drop board for managers (OPEN/FULL), static otherwise */}
      {canMove ? (
        <RosterBoard
          tournamentId={t.id}
          capacity={t.capacity}
          initial={{
            CONFIRMED: confirmed.map((r) => ({
              userId: r.userId,
              name: playerName(r),
              skill: r.user.skillLevel,
            })),
            ALTERNATE: alternates.map((r) => ({
              userId: r.userId,
              name: playerName(r),
              skill: r.user.skillLevel,
            })),
            WAITLIST: waitlist.map((r) => ({
              userId: r.userId,
              name: playerName(r),
              skill: r.user.skillLevel,
            })),
          }}
        />
      ) : (
      <div className="grid gap-4 md:grid-cols-3">
        <RosterColumn title={`Confirmed (${confirmed.length}/${t.capacity})`}>
          {canReorder && (
            <p className="pb-1 text-xs text-gray-400">
              Order = rotation order (player 1 rests first). Use ↑↓ to arrange.
            </p>
          )}
          {confirmed.map((r, i) => (
            <div
              key={r.id}
              className="flex items-center justify-between py-1.5 text-sm"
            >
              <span className="text-ink">
                <span className="mr-1 text-xs text-gray-400">{i + 1}.</span>
                {playerName(r)}
                {r.user.skillLevel != null && (
                  <span className="ml-1 text-xs text-gray-400">
                    {r.user.skillLevel.toFixed(1)}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1">
                {canReorder && (
                  <ReorderControls
                    tournamentId={t.id}
                    userId={r.userId}
                    canUp={i > 0}
                    canDown={i < confirmed.length - 1}
                  />
                )}
                {canMove && (
                  <MovePlayerControls
                    tournamentId={t.id}
                    userId={r.userId}
                    status="CONFIRMED"
                    hasConfirmedVacancy={hasConfirmedVacancy}
                  />
                )}
                {canRemove && (
                  <RemovePlayerButton tournamentId={t.id} userId={r.userId} />
                )}
              </span>
            </div>
          ))}
          {confirmed.length === 0 && <Empty />}
        </RosterColumn>

        <RosterColumn title={`Alternates (${alternates.length})`}>
          {alternates.map((r) => (
            <RosterRow
              key={r.id}
              name={`${r.alternateIndex}. ${playerName(r)}`}
              skill={r.user.skillLevel}
              host={canRemove}
              tournamentId={t.id}
              userId={r.userId}
              move={canMove ? { status: "ALTERNATE", hasConfirmedVacancy } : undefined}
            />
          ))}
          {alternates.length === 0 && <Empty />}
        </RosterColumn>

        <RosterColumn title={`Waitlist (${waitlist.length})`}>
          {waitlist.map((r) => (
            <RosterRow
              key={r.id}
              name={`${r.waitlistOrder}. ${playerName(r)}`}
              skill={r.user.skillLevel}
              host={canRemove}
              tournamentId={t.id}
              userId={r.userId}
              move={canMove ? { status: "WAITLIST", hasConfirmedVacancy } : undefined}
            />
          ))}
          {waitlist.length === 0 && <Empty />}
        </RosterColumn>
      </div>
      )}

      {/* Standings (once any score is in, or completed) */}
      {standings && (standings.matchesScored > 0 || t.status === "COMPLETED") && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold text-navy">
            {t.status === "COMPLETED" ? "Final standings 🏆" : "Standings (live)"}
          </h2>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2 text-center" title="Match points">Pts</th>
                  <th className="px-3 py-2 text-center">W-L</th>
                  <th className="px-3 py-2 text-center" title={`${scoreUnit} differential (for − against)`}>Diff</th>
                </tr>
              </thead>
              <tbody>
                {standings.rows.map((s) => (
                  <tr key={s.userId} className="border-b border-gray-100 last:border-0">
                    <td className="px-3 py-1.5 text-gray-500">{s.rank}</td>
                    <td className="px-3 py-1.5 text-ink">{s.name}</td>
                    <td className="px-3 py-1.5 text-center font-semibold text-navy">{s.points}</td>
                    <td className="px-3 py-1.5 text-center">{s.wins}-{s.losses}</td>
                    <td className="px-3 py-1.5 text-center text-gray-600">
                      {s.pointDiff > 0 ? `+${s.pointDiff}` : s.pointDiff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      {/* Schedule + scores (after lock) */}
      {schedule.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">
              {scoringOpen ? "Enter scores" : "Schedule"} · {schedule.length} round
              {schedule.length === 1 ? "" : "s"}
            </h2>
            <Link
              href={`/tournaments/${t.id}/print`}
              className="text-sm font-medium text-royal hover:underline"
            >
              Print sheet ↗
            </Link>
          </div>
          <MatchScores rounds={schedule} canScore={scoringOpen} />
        </section>
      )}

      {/* Host controls */}
      {isHost && (
        <Card className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold text-navy">Host controls</h2>
            {t.status !== "CANCELLED" && t.status !== "COMPLETED" && (
              <Link
                href={`/tournaments/${t.id}/edit`}
                className="shrink-0 text-sm font-medium text-royal hover:underline"
              >
                Edit details &amp; signup window
              </Link>
            )}
          </div>
          {(["DRAFT", "OPEN", "FULL", "LOCKED"].includes(t.status) ||
            (t.status === "IN_PROGRESS" && allScored)) && (
            <div className="flex flex-wrap items-center gap-3">
              {t.status === "DRAFT" && <PublishButton tournamentId={t.id} />}
              {(t.status === "OPEN" || t.status === "FULL") && (
                <LockButton
                  tournamentId={t.id}
                  disabled={Boolean(lockReason)}
                  reason={lockReason}
                />
              )}
              {t.status === "LOCKED" && <UnlockButton tournamentId={t.id} />}
              {(t.status === "LOCKED" || t.status === "IN_PROGRESS") && allScored && (
                <CompleteButton tournamentId={t.id} />
              )}
            </div>
          )}
          {t.status !== "CANCELLED" && t.status !== "COMPLETED" && (
            <div>
              <p className="mb-1 text-sm font-medium text-ink">Add a player</p>
              <AddPlayer tournamentId={t.id} candidates={candidates} />
            </div>
          )}

          {manageable && (
            <div>
              <p className="mb-1 text-sm font-medium text-ink">Co-hosts</p>
              <p className="mb-2 text-xs text-gray-500">
                Co-hosts can manage this tournament with you.
              </p>
              <CoHostManager
                tournamentId={t.id}
                current={hosts}
                candidates={coHostCandidates}
              />
            </div>
          )}

          {(t.status === "LOCKED" || t.status === "IN_PROGRESS") && (
            <div>
              <p className="mb-1 text-sm font-medium text-ink">
                Scorekeepers
              </p>
              <p className="mb-2 text-xs text-gray-500">
                Deputize players to enter scores from their phone.
              </p>
              <ScorekeeperManager
                tournamentId={t.id}
                current={scorekeepers}
                candidates={scorekeeperCandidates}
              />
            </div>
          )}

          {canTransition(t.status, "CANCELLED") && (
            <div className="border-t border-gray-100 pt-3">
              <p className="mb-1 text-sm font-medium text-ink">Cancel tournament</p>
              <p className="mb-2 text-xs text-gray-500">
                Pick a reason — all registered players are notified by email.
              </p>
              <CancelButton tournamentId={t.id} />
            </div>
          )}

          {t.status === "CANCELLED" && (
            <div className="border-t border-gray-100 pt-3">
              <p className="mb-1 text-sm font-medium text-ink">Danger zone</p>
              <p className="mb-2 text-xs text-gray-500">
                This tournament is cancelled. Deleting removes it permanently.
                (Completed tournaments with scores can never be deleted.)
              </p>
              <DeleteTournamentButton tournamentId={t.id} />
            </div>
          )}
        </Card>
      )}

      {/* Recurring series controls */}
      {series && series.total > 1 && (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold text-navy">Recurring series</h2>
            <p className="mt-1 text-sm text-gray-600">
              Part of a series of {series.total} tournaments · {series.remaining}{" "}
              upcoming · {series.drafts} draft{series.drafts === 1 ? "" : "s"}.
              Actions apply to every tournament in the series.
            </p>
          </div>
          {series.drafts > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <PublishSeriesButton seriesId={t.seriesId!} count={series.drafts} />
            </div>
          )}
          {series.remaining > 0 && (
            <div className="border-t border-gray-100 pt-3">
              <p className="mb-1 text-sm font-medium text-ink">
                Cancel remaining
              </p>
              <p className="mb-2 text-xs text-gray-500">
                Applies the reason to every upcoming tournament in the series.
              </p>
              <CancelSeriesButton seriesId={t.seriesId!} count={series.remaining} />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function RosterColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <h3 className="mb-2 text-sm font-semibold text-navy">{title}</h3>
      <div className="flex flex-col divide-y divide-gray-100">{children}</div>
    </Card>
  );
}

function RosterRow({
  name,
  skill,
  host,
  tournamentId,
  userId,
  move,
}: {
  name: string;
  skill: number | null;
  host: boolean;
  tournamentId: string;
  userId: string;
  move?: { status: "ALTERNATE" | "WAITLIST"; hasConfirmedVacancy: boolean };
}) {
  return (
    <div className="flex items-center justify-between gap-1 py-1.5 text-sm">
      <span className="text-ink">
        {name}
        {skill != null && (
          <span className="ml-1 text-xs text-gray-400">{skill.toFixed(1)}</span>
        )}
      </span>
      <span className="flex items-center gap-1">
        {move && (
          <MovePlayerControls
            tournamentId={tournamentId}
            userId={userId}
            status={move.status}
            hasConfirmedVacancy={move.hasConfirmedVacancy}
          />
        )}
        {host && <RemovePlayerButton tournamentId={tournamentId} userId={userId} />}
      </span>
    </div>
  );
}

function Empty() {
  return <p className="py-1.5 text-sm text-gray-400">—</p>;
}
