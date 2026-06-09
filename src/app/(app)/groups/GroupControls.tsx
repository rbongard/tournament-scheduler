"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select } from "@/components/ui/primitives";
import {
  createGroup,
  renameGroup,
  archiveGroup,
  unarchiveGroup,
  deleteGroup,
  addGroupCoOwner,
  removeGroupCoOwner,
  type GroupState,
} from "./actions";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      setError(null);
      try {
        const res = (await fn()) as { error?: string } | undefined;
        if (res?.error) setError(res.error);
        else router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      }
    });
  return { pending, error, run };
}

export function NewGroupForm() {
  const [state, action, pending] = useActionState<GroupState, FormData>(createGroup, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col text-sm font-medium text-ink">
        Group name
        <Input name="name" placeholder="e.g. Summer 2026" className="mt-1 w-64" required />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create group"}
      </Button>
      {state.error && <span className="text-sm text-red-600">{state.error}</span>}
    </form>
  );
}

export function RenameGroup({ id, name }: { id: string; name: string }) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="text-xs font-medium text-royal hover:underline"
      >
        Rename
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-8 w-44" />
      <Button
        className="px-2 py-1 text-xs"
        disabled={pending || !value.trim()}
        onClick={() => run(async () => {
          const res = await renameGroup(id, value);
          if (!res?.error) setEditing(false);
          return res;
        })}
      >
        Save
      </Button>
      <button onClick={() => { setEditing(false); setValue(name); }} className="text-xs text-gray-500">
        Cancel
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function DeleteGroupButton({ id }: { id: string }) {
  const { pending, error, run } = useAction();
  return (
    <span className="flex items-center gap-1">
      <Button
        variant="ghost"
        className="px-2 py-1 text-xs text-red-600"
        disabled={pending}
        onClick={() => {
          if (confirm("Delete this empty group? This can't be undone."))
            run(() => deleteGroup(id));
        }}
      >
        Delete
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function ArchiveToggle({ id, archived }: { id: string; archived: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <span className="flex items-center gap-1">
      <Button
        variant={archived ? "secondary" : "ghost"}
        className="px-2 py-1 text-xs"
        disabled={pending}
        onClick={() => {
          if (archived) return run(() => unarchiveGroup(id));
          if (confirm("Archive this group? Its tournaments stay, but it's hidden from stats by default and can't take new tournaments."))
            run(() => archiveGroup(id));
        }}
      >
        {archived ? "Unarchive" : "Archive"}
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function GroupCoOwnerManager({
  groupId,
  current,
  candidates,
}: {
  groupId: string;
  current: { id: string; label: string }[];
  candidates: { id: string; label: string }[];
}) {
  const { pending, error, run } = useAction();
  const [userId, setUserId] = useState("");
  return (
    <div className="flex flex-col gap-2">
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
              onClick={() => run(() => removeGroupCoOwner(groupId, c.id))}
              className="text-royal/60 hover:text-royal"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      {candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={userId} onChange={(e) => setUserId(e.target.value)} className="max-w-xs">
            <option value="">Add a co-owner…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </Select>
          <Button
            variant="secondary"
            className="px-3 py-1 text-sm"
            disabled={pending || !userId}
            onClick={() => { run(() => addGroupCoOwner(groupId, userId)); setUserId(""); }}
          >
            Add
          </Button>
        </div>
      )}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
