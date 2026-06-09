"use client";

import { useState, useTransition } from "react";
import { Button, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { enterScore } from "../actions";

interface M {
  id: string;
  court: number;
  teamA: string[];
  teamB: string[];
  sittingOut: string[];
  scoreA: number | null;
  scoreB: number | null;
}
interface R {
  id: string;
  roundNumber: number;
  matches: M[];
}

export function MatchScores({
  rounds,
  canScore,
}: {
  rounds: R[];
  canScore: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {rounds.map((r) => (
        <div key={r.id} className="rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-navy">
            Round {r.roundNumber}
          </h3>
          <div className="flex flex-col divide-y divide-gray-100">
            {r.matches.map((m) => (
              <MatchRow key={m.id} m={m} canScore={canScore} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Partners stacked one per line (no "&"), aligned toward the score boxes. */
function StackedTeam({
  players,
  align,
}: {
  players: string[];
  align: "right" | "left";
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-center text-sm leading-tight",
        align === "right" ? "text-right" : "text-left",
      )}
    >
      {players.map((p, i) => (
        <span key={i} className="whitespace-nowrap text-ink">
          {p}
        </span>
      ))}
    </div>
  );
}

function MatchRow({ m, canScore }: { m: M; canScore: boolean }) {
  const [a, setA] = useState(m.scoreA?.toString() ?? "");
  const [b, setB] = useState(m.scoreB?.toString() ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const dirty =
    a !== (m.scoreA?.toString() ?? "") || b !== (m.scoreB?.toString() ?? "");

  const save = (clear = false) => {
    setError(null);
    setSaved(false);
    start(async () => {
      const res = await enterScore(
        m.id,
        clear || a === "" ? null : Number(a),
        clear || b === "" ? null : Number(b),
      );
      if (res?.error) setError(res.error);
      else setSaved(true);
    });
  };

  return (
    <div className="py-2">
      <div className="mb-1 text-center text-xs text-gray-400">Court {m.court}</div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <StackedTeam players={m.teamA} align="right" />

        <div className="flex items-center justify-center gap-1">
          {canScore ? (
            <>
              <Input
                value={a}
                onChange={(e) => setA(e.target.value)}
                inputMode="numeric"
                className="w-11 px-1 py-1 text-center"
                aria-label="Team A score"
              />
              <span className="text-gray-400">–</span>
              <Input
                value={b}
                onChange={(e) => setB(e.target.value)}
                inputMode="numeric"
                className="w-11 px-1 py-1 text-center"
                aria-label="Team B score"
              />
            </>
          ) : (
            <span className="font-mono text-sm text-ink">
              {m.scoreA != null && m.scoreB != null
                ? `${m.scoreA} – ${m.scoreB}`
                : "—  –  —"}
            </span>
          )}
        </div>

        <StackedTeam players={m.teamB} align="left" />
      </div>

      {canScore && (dirty || error || (saved && !dirty)) && (
        <div className="mt-1 flex items-center justify-center gap-2">
          <Button
            className="px-2 py-0.5 text-xs"
            disabled={pending || !dirty}
            onClick={() => save(false)}
          >
            {pending ? "…" : "Save"}
          </Button>
          {(m.scoreA != null || a !== "") && (
            <Button
              variant="ghost"
              className="px-2 py-0.5 text-xs"
              disabled={pending}
              onClick={() => {
                setA("");
                setB("");
                save(true);
              }}
            >
              Clear
            </Button>
          )}
          {saved && !dirty && <span className="text-xs text-green-600">✓ saved</span>}
          {error && <span className="text-xs text-red-600">{error}</span>}
        </div>
      )}

      {m.sittingOut.length > 0 && (
        <p className="mt-1 text-center text-xs text-gray-400">
          sitting: {m.sittingOut.join(", ")}
        </p>
      )}
    </div>
  );
}
