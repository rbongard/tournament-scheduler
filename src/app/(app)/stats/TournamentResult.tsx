import Link from "next/link";
import { Card } from "@/components/ui/primitives";

export interface ResultSnap {
  userId: string | null;
  rank: number;
  points: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

export const diff = (s: ResultSnap) => s.pointsFor - s.pointsAgainst;
export const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

/**
 * Explain how a points-tie group was ordered: the first configured tie-breaker
 * whose values actually differ across the tied players. Point differential and
 * points-for come straight from the snapshots; head-to-head can't be
 * reconstructed from them, so it's the labelled fallback.
 */
function describeTie(
  group: { name: string; s: ResultSnap }[],
  tieBreakers: string[],
  unit: string,
): { label: string; parts: string[] } {
  for (const tb of tieBreakers) {
    if (tb === "POINT_DIFF") {
      const vals = group.map((g) => diff(g.s));
      if (new Set(vals).size > 1)
        return { label: `${unit} differential`, parts: group.map((g) => `${g.name} ${fmt(diff(g.s))}`) };
    }
    if (tb === "POINTS_FOR") {
      const vals = group.map((g) => g.s.pointsFor);
      if (new Set(vals).size > 1)
        return { label: `${unit}s scored`, parts: group.map((g) => `${g.name} ${g.s.pointsFor}`) };
    }
  }
  return { label: "head-to-head", parts: group.map((g) => g.name) };
}

/** One tournament's finishing order, with points and tie-break explanations. */
export function TournamentResultCard({
  title,
  href,
  dateText,
  standings,
  nameOf,
  tieBreakers,
  highlightUserId,
  scoreUnit = "point",
}: {
  title: string;
  href: string;
  dateText: string;
  standings: ResultSnap[];
  nameOf: Map<string, string>;
  tieBreakers: string[];
  highlightUserId?: string;
  scoreUnit?: string;
}) {
  const sorted = [...standings].sort((a, b) => a.rank - b.rank);
  const total = sorted.length;
  const me = highlightUserId ? sorted.find((s) => s.userId === highlightUserId) : undefined;

  // Group rows that share points to surface broken ties.
  const tieGroups: { points: number; rows: ResultSnap[] }[] = [];
  for (const s of sorted) {
    const last = tieGroups[tieGroups.length - 1];
    if (last && last.points === s.points) last.rows.push(s);
    else tieGroups.push({ points: s.points, rows: [s] });
  }
  const notes = tieGroups
    .filter((g) => g.rows.length > 1)
    .map((g) => {
      const named = g.rows.map((s) => ({ name: nameOf.get(s.userId ?? "") ?? "—", s }));
      const d = describeTie(named, tieBreakers, scoreUnit);
      return { leader: g.rows.some((s) => s.rank === 1), points: g.points, ...d };
    });

  return (
    <Card className="flex flex-col gap-3 p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <Link href={href} className="font-semibold text-navy hover:underline">
          {title}
        </Link>
        <span className="text-xs text-gray-500">{dateText}</span>
      </div>
      {me && highlightUserId && (
        <p className="px-5 text-sm text-gray-600">
          {nameOf.get(highlightUserId)} finished{" "}
          <strong className="text-ink">
            {ordinal(me.rank)} of {total}
          </strong>{" "}
          · {me.points} pts · {me.wins}-{me.losses} · diff {fmt(diff(me))}
        </p>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-gray-200 text-left text-xs uppercase text-gray-500">
            <th className="px-5 py-1.5">#</th>
            <th className="px-3 py-1.5">Player</th>
            <th className="px-3 py-1.5 text-center" title="Match points">Pts</th>
            <th className="px-3 py-1.5 text-center">W-L</th>
            <th className="px-3 py-1.5 text-center" title={`${scoreUnit} differential`}>Diff</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => (
            <tr
              key={s.userId}
              className={`border-b border-gray-100 last:border-0 ${
                s.userId === highlightUserId ? "bg-royal/5" : ""
              }`}
            >
              <td className="px-5 py-1.5 text-gray-500">{s.rank}</td>
              <td className="px-3 py-1.5 text-ink">{nameOf.get(s.userId ?? "") ?? "—"}</td>
              <td className="px-3 py-1.5 text-center font-medium">{s.points}</td>
              <td className="px-3 py-1.5 text-center">{s.wins}-{s.losses}</td>
              <td className="px-3 py-1.5 text-center text-gray-500">{fmt(diff(s))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {notes.length > 0 && (
        <div className="flex flex-col gap-1 px-5 pb-4 text-xs text-gray-500">
          {notes.map((n, i) => (
            <p key={i}>
              {n.leader ? "🥇 " : "🤝 "}
              Tied on {n.points} pts — ranked by {n.label}: {n.parts.join(", ")}.
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
