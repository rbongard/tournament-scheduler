"use client";

import { useActionState } from "react";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { updateProfile, type ProfileState } from "./actions";

export function ProfileForm({
  defaults,
  rating,
}: {
  defaults: {
    name: string;
    displayName: string;
    skillLevel: number | null;
    duprRating: number | null;
    notifyRoster: boolean;
    notifyReminders: boolean;
  };
  rating: {
    skillLevels: readonly number[];
    skillLabel: string;
    secondaryLabel: string;
    secondaryHint: string;
  };
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    updateProfile,
    {},
  );

  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Label hint="Your full name — seen by hosts and admins.">
        Name
        <Input name="name" defaultValue={defaults.name} required />
      </Label>

      <Label hint="The name other members see on rosters, schedules, and standings. Must be unique; defaults to your name if blank.">
        Display name
        <Input
          name="displayName"
          defaultValue={defaults.displayName}
          maxLength={40}
          placeholder={defaults.name || "e.g. Rich B."}
        />
      </Label>

      <Label hint="Self-rated skill level.">
        {rating.skillLabel}
        <Select
          name="skillLevel"
          defaultValue={defaults.skillLevel?.toFixed(1) ?? ""}
        >
          <option value="">— not set —</option>
          {rating.skillLevels.map((s) => (
            <option key={s} value={s.toFixed(1)}>
              {s.toFixed(1)}
            </option>
          ))}
        </Select>
      </Label>

      <Label hint={rating.secondaryHint}>
        {rating.secondaryLabel}
        <Input
          name="duprRating"
          type="number"
          step="0.001"
          min="1"
          max="17"
          defaultValue={defaults.duprRating ?? ""}
          placeholder="e.g. 3.742"
        />
      </Label>

      <fieldset className="flex flex-col gap-2 border-t border-gray-100 pt-4">
        <legend className="text-sm font-medium text-ink">
          Email notifications
        </legend>
        <p className="text-xs text-gray-500">
          Confirmations, spot offers, and cancellations always send.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="notifyRoster"
            defaultChecked={defaults.notifyRoster}
            className="accent-royal"
          />
          Roster updates (moved to alternate / waitlist / moved up)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="notifyReminders"
            defaultChecked={defaults.notifyReminders}
            className="accent-royal"
          />
          Tournament reminders
        </label>
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
        {state.ok && <span className="text-sm text-green-600">Saved ✓</span>}
        {state.error && (
          <span className="text-sm text-red-600">{state.error}</span>
        )}
      </div>
    </form>
  );
}
