import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { whenText } from "@/lib/tournaments";
import { getClubTimezone, getBrand } from "@/lib/club";
import { getScheduleView, type ScheduleRoundView } from "@/lib/schedule";
import { getStandings, type StandingsView } from "@/lib/scoring";
import { ClubLogo } from "@/components/ClubLogo";
import { PrintButton } from "./PrintButton";

export default async function PrintSchedulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const t = await prisma.tournament.findUnique({ where: { id } });
  if (!t) notFound();
  const tz = await getClubTimezone();
  const brand = await getBrand();
  const schedule = await getScheduleView(id);
  const completed = t.status === "COMPLETED";
  const standings: StandingsView | null = completed ? await getStandings(id) : null;

  // Adapt to size: small events read better in portrait/single column; larger
  // ones use landscape, two-up. Group rounds into rows so each row stays whole
  // across page breaks (reliable, unlike CSS grid/columns in print).
  const landscape = schedule.length > 6;
  const perRow = landscape ? 2 : 1;
  const rows: ScheduleRoundView[][] = [];
  for (let i = 0; i < schedule.length; i += perRow) {
    rows.push(schedule.slice(i, i + perRow));
  }

  return (
    <div className={landscape ? "mx-auto max-w-5xl" : "mx-auto max-w-2xl"}>
      <style>{`
        @media print {
          @page { size: letter ${landscape ? "landscape" : "portrait"}; margin: 0.45in; }
          html, body { background: #fff !important; }
        }
      `}</style>

      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/tournaments/${id}`} className="text-sm text-royal hover:underline">
          ← Back
        </Link>
        <PrintButton />
      </div>

      <article className="rounded-lg border border-gray-200 bg-white p-6 print:border-0 print:p-0">
        <header className="mb-4 flex items-center gap-3 border-b-2 border-navy pb-3">
          <ClubLogo src={brand.logoSrc} alt="" size={44} />
          <div>
            <h1 className="text-xl font-bold text-navy">
              {t.title}
              {completed ? " — Final Results" : ""}
            </h1>
            <p className="text-sm text-gray-600">
              {whenText(t.startsAt, tz)}
              {t.venue ? ` · ${t.venue}` : ""} · {t.courtCount} court
              {t.courtCount === 1 ? "" : "s"}
            </p>
          </div>
        </header>

        {/* Final standings (completed only) */}
        {standings && standings.rows.length > 0 && (
          <section className="mb-5 break-inside-avoid">
            <h2 className="mb-2 font-semibold text-navy">Final standings 🏆</h2>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-500">
                  <th className="py-1 pr-2">#</th>
                  <th className="py-1 pr-2">Player</th>
                  <th className="py-1 pr-2 text-center">Pts</th>
                  <th className="py-1 pr-2 text-center">W-L</th>
                  <th className="py-1 pr-2 text-center">Diff</th>
                </tr>
              </thead>
              <tbody>
                {standings.rows.map((s) => (
                  <tr key={s.userId} className="border-b border-gray-200">
                    <td className="py-1 pr-2 text-gray-500">{s.rank}</td>
                    <td className="py-1 pr-2">{s.name}</td>
                    <td className="py-1 pr-2 text-center font-semibold">{s.points}</td>
                    <td className="py-1 pr-2 text-center">{s.wins}-{s.losses}</td>
                    <td className="py-1 pr-2 text-center">
                      {s.pointDiff > 0 ? `+${s.pointDiff}` : s.pointDiff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {schedule.length === 0 ? (
          <p className="text-sm text-gray-600">
            No schedule yet — a host needs to lock the roster to generate it.
          </p>
        ) : (
          <>
            <h2 className="mb-2 font-semibold text-navy">
              {completed ? "Results by round" : "Score sheet"}
            </h2>
            {/* Each row holds up to `perRow` rounds and never splits across pages. */}
            <div className="flex flex-col gap-4">
              {rows.map((row, ri) => (
                <div key={ri} className="flex gap-6 break-inside-avoid">
                  {row.map((r) => (
                    <RoundCard key={r.id} round={r} showScores={completed} />
                  ))}
                  {/* keep a lone round at half width in landscape */}
                  {row.length < perRow && <div className="flex-1" />}
                </div>
              ))}
            </div>
          </>
        )}
      </article>
    </div>
  );
}

function RoundCard({
  round,
  showScores,
}: {
  round: ScheduleRoundView;
  showScores: boolean;
}) {
  return (
    <section className="flex-1 self-start rounded-md border border-gray-300">
      <h3 className="rounded-t-md bg-gray-50 px-3 py-1 text-sm font-semibold text-navy">
        Round {round.roundNumber}
      </h3>
      <table className="w-full table-fixed border-collapse text-sm">
        <colgroup>
          <col className="w-8" />
          <col />
          <col className="w-24" />
          <col />
        </colgroup>
        <tbody>
          {round.matches.map((m) => (
            <tr key={m.id} className="border-t border-gray-200">
              <td className="px-2 py-2 text-center text-xs text-gray-400">{m.court}</td>
              <td className="px-1 py-2 text-right">
                <TeamNames players={m.teamA} />
              </td>
              <td className="px-1 py-2">
                {showScores ? (
                  <span className="block text-center font-semibold">
                    {m.scoreA} – {m.scoreB}
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-1">
                    <span className="inline-block h-6 w-8 rounded-sm border border-gray-400" />
                    <span className="text-gray-400">–</span>
                    <span className="inline-block h-6 w-8 rounded-sm border border-gray-400" />
                  </span>
                )}
              </td>
              <td className="px-1 py-2">
                <TeamNames players={m.teamB} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {round.matches.some((m) => m.sittingOut.length > 0) && (
        <p className="border-t border-gray-200 px-3 py-1 text-xs text-gray-500">
          Sitting out: {round.matches.flatMap((m) => m.sittingOut).join(", ")}
        </p>
      )}
    </section>
  );
}

/** Each partner on its own line, with "&" kept on the first — never wraps mid-name. */
function TeamNames({ players }: { players: string[] }) {
  return (
    <>
      {players.map((p, i) => (
        <div key={i} className="whitespace-nowrap leading-tight">
          {p}
          {i < players.length - 1 ? " &" : ""}
        </div>
      ))}
    </>
  );
}
