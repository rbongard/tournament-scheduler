"use client";

import { useActionState, useState, useTransition } from "react";
import type { Role } from "@prisma/client";
import { Button, Input, Label, Card } from "@/components/ui/primitives";
import {
  createMember,
  sendInvite,
  setMemberRoles,
  setMemberStatus,
  revokeInvitation,
  adminRequestEmailChange,
  setMemberDisplayName,
  deleteMember,
  type ActionState,
} from "./actions";

const ALL_ROLES: Role[] = ["MEMBER", "HOST", "ADMIN"];

export function MemberForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    createMember,
    {},
  );
  const [preseed, setPreseed] = useState(false);
  return (
    <Card>
      <h2 className="font-semibold text-navy">Add a member</h2>
      <p className="mt-1 text-xs text-gray-500">
        Creates the account and (by default) emails them an invite. Tick “pre-seed
        only” to add them without inviting yet — handy for filling in past results
        first. Either way they claim this account on first sign-in.
      </p>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Label>
            Email
            <Input name="email" type="email" required placeholder="player@example.com" />
          </Label>
          <Label hint="Optional — they can set it later.">
            Name
            <Input name="name" placeholder="Jane Doe" />
          </Label>
          <Label hint="Public name shown to other members (unique). Optional.">
            Display name
            <Input name="displayName" maxLength={40} placeholder="Jane D." />
          </Label>
          <Label hint="Optional self-rating.">
            Skill level
            <Input name="skillLevel" type="number" step="0.5" min="1" max="7" placeholder="3.5" />
          </Label>
        </div>
        <fieldset className="flex flex-wrap gap-4">
          {ALL_ROLES.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="roles"
                value={r}
                defaultChecked={r === "MEMBER"}
                className="accent-royal"
              />
              {r}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            name="preseed"
            checked={preseed}
            onChange={(e) => setPreseed(e.target.checked)}
            className="accent-royal"
          />
          Pre-seed only — don’t send the invite email yet
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : preseed ? "Add member" : "Add & invite"}
          </Button>
          {state.ok && <span className="text-sm text-green-600">{state.message}</span>}
          {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        </div>
      </form>
    </Card>
  );
}

export function SendInviteButton({ id, resend }: { id: string; resend?: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await sendInvite(id);
            if (res.error) setError(res.error);
            else setNote(res.message ?? "Sent.");
          })
        }
        className="text-xs font-medium text-royal hover:underline disabled:opacity-50"
      >
        {pending ? "Sending…" : resend ? "Resend invite" : "Send invite"}
      </button>
      {note && <span className="text-xs text-green-700">{note}</span>}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function MemberControls({
  id,
  roles,
  disabled,
  isSelf,
}: {
  id: string;
  roles: Role[];
  disabled: boolean;
  isSelf: boolean;
}) {
  const [selected, setSelected] = useState<Role[]>(roles);
  const [pending, start] = useTransition();

  const toggle = (r: Role) =>
    setSelected((cur) =>
      cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r],
    );

  const dirty =
    selected.length !== roles.length ||
    selected.some((r) => !roles.includes(r));

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex gap-3">
        {ALL_ROLES.map((r) => (
          <label key={r} className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={selected.includes(r)}
              onChange={() => toggle(r)}
              className="accent-royal"
            />
            {r}
          </label>
        ))}
      </div>
      {dirty && (
        <Button
          variant="secondary"
          className="px-2 py-1 text-xs"
          disabled={pending}
          onClick={() => start(() => setMemberRoles(id, selected))}
        >
          Save roles
        </Button>
      )}
      {!isSelf && (
        <Button
          variant={disabled ? "secondary" : "ghost"}
          className="px-2 py-1 text-xs"
          disabled={pending}
          onClick={() => start(() => setMemberStatus(id, !disabled))}
        >
          {disabled ? "Enable" : "Disable"}
        </Button>
      )}
    </div>
  );
}

/** Admin: change a member's email — sends a confirmation link to the new address. */
export function ChangeMemberEmail({ id }: { id: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!editing) {
    return (
      <span className="flex items-center gap-2">
        <button
          onClick={() => {
            setEditing(true);
            setError(null);
          }}
          className="text-xs font-medium text-royal hover:underline"
        >
          Change email
        </button>
        {note && <span className="text-xs text-green-700">{note}</span>}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Input
        type="email"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="new@email.com"
        className="h-8 w-48"
      />
      <Button
        className="px-2 py-1 text-xs"
        disabled={pending || !value.trim()}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await adminRequestEmailChange(id, value);
            if (res.error) setError(res.error);
            else {
              setNote(res.message ?? "Confirmation link sent.");
              setEditing(false);
              setValue("");
            }
          })
        }
      >
        Send link
      </Button>
      <button onClick={() => setEditing(false)} className="text-xs text-gray-500">
        Cancel
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

/** Admin: delete a member with no history (shown only when deletable). */
export function DeleteMemberButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button
        disabled={pending}
        onClick={() => {
          if (confirm(`Delete ${label}? This can't be undone.`))
            start(async () => {
              setError(null);
              const res = await deleteMember(id);
              if (res.error) setError(res.error);
            });
        }}
        className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      className="px-2 py-1 text-xs text-red-600"
      disabled={pending}
      onClick={() => start(() => revokeInvitation(id))}
    >
      Revoke
    </Button>
  );
}

/** Admin: set/clear a member's public display name (unique). */
export function ChangeMemberDisplayName({
  id,
  current,
}: {
  id: string;
  current: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(current ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!editing) {
    return (
      <button
        onClick={() => {
          setEditing(true);
          setError(null);
          setValue(current ?? "");
        }}
        className="text-xs font-medium text-royal hover:underline"
      >
        {current ? "Edit display name" : "Set display name"}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Display name"
        maxLength={40}
        className="h-8 w-48"
      />
      <Button
        className="px-2 py-1 text-xs"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await setMemberDisplayName(id, value);
            if (res.error) setError(res.error);
            else setEditing(false);
          })
        }
      >
        Save
      </Button>
      <button onClick={() => setEditing(false)} className="text-xs text-gray-500">
        Cancel
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
