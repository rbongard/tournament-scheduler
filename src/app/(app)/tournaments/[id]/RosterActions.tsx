"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Select } from "@/components/ui/primitives";
import { CANCEL_REASONS } from "@/lib/cancel-reasons";
import {
  signUp,
  withdraw,
  publishTournament,
  cancelTournament,
  hostRemovePlayer,
  hostAddPlayer,
  acceptMyOffer,
  declineMyOffer,
  lockTournament,
  unlockTournament,
  reorderPlayer,
  publishSeries,
  cancelSeries,
  deleteTournament,
  completeTournament,
  addScorekeeper,
  removeScorekeeper,
  addCoHost,
  removeCoHost,
  hostMovePlayer,
} from "../actions";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string } | void>) => {
    setError(null);
    start(async () => {
      try {
        const res = await fn();
        if (res && "error" in res && res.error) setError(res.error);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      }
    });
  };
  return { pending, error, run };
}

export function OfferBanner({
  offerId,
  expiresLabel,
}: {
  offerId: string;
  expiresLabel: string;
}) {
  const { pending, error, run } = useAction();
  const [done, setDone] = useState<string | null>(null);

  if (done) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
        {done}
      </div>
    );
  }

  return (
    <div className="rounded-lg border-2 border-gold bg-amber-50 p-4">
      <p className="font-semibold text-navy">⏳ A spot just opened — it&apos;s yours!</p>
      <p className="mt-1 text-sm text-gray-600">
        Accept before {expiresLabel} or it passes to the next person.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            run(async () => {
              const res = await acceptMyOffer(offerId);
              if (res?.ok) setDone("🎉 You're confirmed!");
              else if (res?.filled) setDone("That spot was just filled.");
              return res;
            })
          }
        >
          {pending ? "Accepting…" : "Accept the spot"}
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await declineMyOffer(offerId);
              setDone("You declined the spot.");
            })
          }
        >
          Decline
        </Button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </div>
  );
}

export function SignUpButton({
  tournamentId,
  disabled,
  reason,
}: {
  tournamentId: string;
  disabled?: boolean;
  reason?: string | null;
}) {
  const { pending, error, run } = useAction();
  if (disabled) {
    return <p className="text-sm text-gray-500">{reason ?? "Signup unavailable"}</p>;
  }
  return (
    <div className="flex items-center gap-3">
      <Button disabled={pending} onClick={() => run(() => signUp(tournamentId))}>
        {pending ? "Signing up…" : "Sign up"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

export function WithdrawButton({ tournamentId }: { tournamentId: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex items-center gap-3">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          if (confirm("Withdraw from this tournament?")) run(() => withdraw(tournamentId));
        }}
      >
        {pending ? "Withdrawing…" : "Withdraw"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

export function PublishButton({ tournamentId }: { tournamentId: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex items-center gap-2">
      <Button disabled={pending} onClick={() => run(() => publishTournament(tournamentId))}>
        {pending ? "Publishing…" : "Publish for signups"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

export function CancelButton({ tournamentId }: { tournamentId: string }) {
  const { pending, error, run } = useAction();
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="w-full sm:w-56"
      >
        <option value="">Select a reason…</option>
        {CANCEL_REASONS.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
      <Button
        variant="danger"
        disabled={pending || !reason}
        onClick={() => {
          if (confirm(`Cancel this tournament (${reason})? All players will be notified.`))
            run(() => cancelTournament(tournamentId, reason));
        }}
      >
        {pending ? "Cancelling…" : "Cancel tournament"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

export function LockButton({
  tournamentId,
  disabled = false,
  reason,
}: {
  tournamentId: string;
  disabled?: boolean;
  reason?: string;
}) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex items-center gap-2">
      <Button
        disabled={pending || disabled}
        title={disabled ? reason : undefined}
        onClick={() => {
          if (confirm("Lock the roster and generate the schedule?"))
            run(() => lockTournament(tournamentId));
        }}
      >
        {pending ? "Locking…" : "Lock & generate schedule"}
      </Button>
      {disabled && reason ? (
        <span className="text-xs text-gray-500">{reason}</span>
      ) : (
        error && <span className="text-sm text-red-600">{error}</span>
      )}
    </div>
  );
}

export function UnlockButton({ tournamentId }: { tournamentId: string }) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() => {
        if (confirm("Unlock? This discards the generated schedule."))
          run(() => unlockTournament(tournamentId));
      }}
    >
      {pending ? "Unlocking…" : "Unlock"}
    </Button>
  );
}

export function ReorderControls({
  tournamentId,
  userId,
  canUp,
  canDown,
}: {
  tournamentId: string;
  userId: string;
  canUp: boolean;
  canDown: boolean;
}) {
  const { pending, run } = useAction();
  return (
    <span className="flex items-center">
      <button
        aria-label="Move up"
        disabled={pending || !canUp}
        onClick={() => run(() => reorderPlayer(tournamentId, userId, "up"))}
        className="px-1 text-gray-400 hover:text-royal disabled:opacity-30"
      >
        ↑
      </button>
      <button
        aria-label="Move down"
        disabled={pending || !canDown}
        onClick={() => run(() => reorderPlayer(tournamentId, userId, "down"))}
        className="px-1 text-gray-400 hover:text-royal disabled:opacity-30"
      >
        ↓
      </button>
    </span>
  );
}

export function PublishSeriesButton({
  seriesId,
  count,
}: {
  seriesId: string;
  count: number;
}) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() => {
        if (confirm(`Publish all ${count} draft tournament(s) in this series?`))
          run(() => publishSeries(seriesId));
      }}
    >
      {pending ? "Publishing…" : `Publish all drafts (${count})`}
    </Button>
  );
}

export function CancelSeriesButton({
  seriesId,
  count,
}: {
  seriesId: string;
  count: number;
}) {
  const { pending, run } = useAction();
  const [reason, setReason] = useState("");
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Select
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="w-full sm:w-56"
      >
        <option value="">Select a reason…</option>
        {CANCEL_REASONS.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
      <Button
        variant="danger"
        disabled={pending || !reason}
        onClick={() => {
          if (
            confirm(
              `Cancel the ${count} remaining tournament(s) in this series (${reason})? Players will be notified.`,
            )
          )
            run(() => cancelSeries(seriesId, reason));
        }}
      >
        {pending ? "Cancelling…" : `Cancel remaining (${count})`}
      </Button>
    </span>
  );
}

export function DeleteTournamentButton({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <Button
        variant="danger"
        disabled={pending}
        onClick={() => {
          if (
            !confirm(
              "Permanently delete this cancelled tournament? This cannot be undone.",
            )
          )
            return;
          setError(null);
          start(async () => {
            try {
              await deleteTournament(tournamentId);
              router.push("/tournaments");
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not delete");
            }
          });
        }}
      >
        {pending ? "Deleting…" : "Delete permanently"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </span>
  );
}

export function CompleteButton({ tournamentId }: { tournamentId: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex items-center gap-2">
      <Button
        disabled={pending}
        onClick={() => {
          if (confirm("Finalize standings and publish results? Players will be emailed."))
            run(() => completeTournament(tournamentId));
        }}
      >
        {pending ? "Publishing…" : "Complete & publish results"}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}

/** Generic "current chips + add from candidates" manager (co-hosts / scorekeepers). */
function PeopleManager({
  current,
  candidates,
  addLabel,
  onAdd,
  onRemove,
  removableSelf = true,
}: {
  current: { id: string; label: string }[];
  candidates: { id: string; label: string }[];
  addLabel: string;
  onAdd: (userId: string) => Promise<{ error?: string } | void>;
  onRemove: (userId: string) => Promise<{ error?: string } | void>;
  removableSelf?: boolean;
}) {
  const { pending, error, run } = useAction();
  const [userId, setUserId] = useState("");
  return (
    <div className="flex flex-col gap-2">
      {current.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {current.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-full bg-royal/10 px-2 py-0.5 text-xs text-royal"
            >
              {c.label}
              {removableSelf && (
                <button
                  aria-label={`Remove ${c.label}`}
                  disabled={pending}
                  onClick={() => run(() => onRemove(c.id))}
                  className="text-royal/60 hover:text-royal"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="max-w-xs"
          >
            <option value="">{addLabel}</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            className="px-3 py-1 text-sm"
            disabled={pending || !userId}
            onClick={() => {
              run(() => onAdd(userId));
              setUserId("");
            }}
          >
            Add
          </Button>
        </div>
      )}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function CoHostManager({
  tournamentId,
  current,
  candidates,
}: {
  tournamentId: string;
  current: { id: string; label: string }[];
  candidates: { id: string; label: string }[];
}) {
  return (
    <PeopleManager
      current={current}
      candidates={candidates}
      addLabel="Add a co-host…"
      onAdd={(userId) => addCoHost(tournamentId, userId)}
      onRemove={(userId) => removeCoHost(tournamentId, userId)}
    />
  );
}

export function ScorekeeperManager({
  tournamentId,
  current,
  candidates,
}: {
  tournamentId: string;
  current: { id: string; label: string }[];
  candidates: { id: string; label: string }[];
}) {
  const { pending, run } = useAction();
  const [userId, setUserId] = useState("");
  return (
    <div className="flex flex-col gap-2">
      {current.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {current.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-full bg-royal/10 px-2 py-0.5 text-xs text-royal"
            >
              {c.label}
              <button
                aria-label={`Remove ${c.label}`}
                disabled={pending}
                onClick={() => run(() => removeScorekeeper(tournamentId, c.id))}
                className="text-royal/60 hover:text-royal"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="max-w-xs"
          >
            <option value="">Add a scorekeeper…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            className="px-3 py-1 text-sm"
            disabled={pending || !userId}
            onClick={() => {
              run(() => addScorekeeper(tournamentId, userId));
              setUserId("");
            }}
          >
            Add
          </Button>
        </div>
      )}
    </div>
  );
}

/** Host buttons to move a player between confirmed / alternate / waitlist tiers. */
export function MovePlayerControls({
  tournamentId,
  userId,
  status,
  hasConfirmedVacancy,
}: {
  tournamentId: string;
  userId: string;
  status: "CONFIRMED" | "ALTERNATE" | "WAITLIST";
  hasConfirmedVacancy: boolean;
}) {
  const { pending, error, run } = useAction();
  const move = (target: "CONFIRMED" | "ALTERNATE" | "WAITLIST") =>
    run(() => hostMovePlayer(tournamentId, userId, target));
  const btn = "px-1.5 py-1 text-xs";
  return (
    <span className="flex items-center gap-0.5">
      {status !== "CONFIRMED" && hasConfirmedVacancy && (
        <Button variant="ghost" className={`${btn} text-royal`} disabled={pending} onClick={() => move("CONFIRMED")}>
          ← Confirm
        </Button>
      )}
      {status === "WAITLIST" && (
        <Button variant="ghost" className={btn} disabled={pending} onClick={() => move("ALTERNATE")}>
          ← Alt
        </Button>
      )}
      {status === "ALTERNATE" && (
        <Button variant="ghost" className={btn} disabled={pending} onClick={() => move("WAITLIST")}>
          Wait →
        </Button>
      )}
      {status === "CONFIRMED" && (
        <Button variant="ghost" className={btn} disabled={pending} onClick={() => move("ALTERNATE")}>
          Alt →
        </Button>
      )}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function RemovePlayerButton({
  tournamentId,
  userId,
}: {
  tournamentId: string;
  userId: string;
}) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="ghost"
      className="px-2 py-1 text-xs text-red-600"
      disabled={pending}
      onClick={() => {
        if (confirm("Remove this player?")) run(() => hostRemovePlayer(tournamentId, userId));
      }}
    >
      Remove
    </Button>
  );
}

export function AddPlayer({
  tournamentId,
  candidates,
}: {
  tournamentId: string;
  candidates: { id: string; label: string }[];
}) {
  const { pending, error, run } = useAction();
  const [userId, setUserId] = useState("");
  if (candidates.length === 0) {
    return <p className="text-sm text-gray-500">All members are already on the roster.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
        className="max-w-xs"
      >
        <option value="">Add a member…</option>
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </Select>
      <Button
        variant="secondary"
        className="px-3 py-1 text-sm"
        disabled={pending || !userId}
        onClick={() => run(() => hostAddPlayer(tournamentId, userId))}
      >
        Add
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
