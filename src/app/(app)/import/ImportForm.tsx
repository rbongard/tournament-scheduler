"use client";

import { useActionState, useState } from "react";
import { Button, Input, Label, Select, Card } from "@/components/ui/primitives";
import { createImportedTournament, type ImportState } from "./actions";

interface Member {
  id: string;
  label: string;
}
interface Row {
  userId: string;
  wins: string;
  losses: string;
  points: string;
}

const emptyRow = (): Row => ({ userId: "", wins: "", losses: "", points: "" });

export function ImportForm({
  groups,
  members,
}: {
  groups: { id: string; name: string }[];
  members: Member[];
}) {
  const [state, action, pending] = useActionState<ImportState, FormData>(
    createImportedTournament,
    {},
  );
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()]);

  const setRow = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, emptyRow()]);
  const removeRow = (i: number) => setRows((rs) => rs.filter((_, j) => j !== i));

  // Rank = finishing order (row position). Only rows with a player are submitted.
  const results = rows
    .filter((r) => r.userId)
    .map((r, i) => ({
      userId: r.userId,
      rank: i + 1,
      wins: Number(r.wins || 0),
      losses: Number(r.losses || 0),
      points: Number(r.points || 0),
    }));

  return (
    <Card>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="results" value={JSON.stringify(results)} />

        <div className="grid gap-3 sm:grid-cols-3">
          <Label className="sm:col-span-1">
            Tournament title
            <Input name="title" required placeholder="Spring Classic 2024" />
          </Label>
          <Label>
            Date
            <Input name="date" type="date" required />
          </Label>
          <Label>
            Group / season
            <Select name="groupId" required defaultValue="">
              <option value="" disabled>
                — pick a group —
              </option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Label>
        </div>

        <div>
          <p className="text-sm font-medium text-ink">
            Final standings <span className="font-normal text-gray-500">(top to bottom = finishing order)</span>
          </p>
          <div className="mt-2 flex flex-col gap-2">
            <div className="hidden grid-cols-[2rem_1fr_4rem_4rem_4rem_2rem] gap-2 text-xs text-gray-400 sm:grid">
              <span>#</span>
              <span>Player</span>
              <span>Wins</span>
              <span>Losses</span>
              <span>Points</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div
                key={i}
                className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[2rem_1fr_4rem_4rem_4rem_2rem]"
              >
                <span className="text-sm text-gray-400">{r.userId ? i + 1 : "·"}</span>
                <Select
                  value={r.userId}
                  onChange={(e) => setRow(i, { userId: e.target.value })}
                  className="col-span-1"
                >
                  <option value="">— player —</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min="0"
                  value={r.wins}
                  onChange={(e) => setRow(i, { wins: e.target.value })}
                  placeholder="W"
                />
                <Input
                  type="number"
                  min="0"
                  value={r.losses}
                  onChange={(e) => setRow(i, { losses: e.target.value })}
                  placeholder="L"
                />
                <Input
                  type="number"
                  value={r.points}
                  onChange={(e) => setRow(i, { points: e.target.value })}
                  placeholder="Pts"
                />
                <button
                  type="button"
                  onClick={() => removeRow(i)}
                  className="text-sm text-gray-400 hover:text-red-600"
                  aria-label="Remove row"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addRow}
            className="mt-2 text-sm font-medium text-royal hover:underline"
          >
            + Add player
          </button>
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending || results.length === 0}>
            {pending ? "Importing…" : "Import tournament"}
          </Button>
          {state.ok && <span className="text-sm text-green-600">{state.message}</span>}
          {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        </div>
      </form>
    </Card>
  );
}
