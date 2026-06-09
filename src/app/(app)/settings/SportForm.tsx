"use client";

import { useActionState } from "react";
import { Button, Label, Select } from "@/components/ui/primitives";
import { updateSport, type SettingsState } from "./actions";

export function SportForm({
  currentSport,
  useSportEmoji,
}: {
  currentSport: string;
  useSportEmoji: boolean;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    updateSport,
    {},
  );

  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Label hint="Drives wording, the default logo, and the self-rating scale (pickleball DUPR vs tennis NTRP).">
        Sport
        <Select name="sport" defaultValue={currentSport}>
          <option value="PICKLEBALL">Pickleball</option>
          <option value="TENNIS">Tennis</option>
        </Select>
      </Label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="useSportEmoji"
          defaultChecked={useSportEmoji}
          className="accent-royal"
        />
        Use the sport emoji in emails (🎾 tennis / 🥒 pickleball)
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save sport"}
        </Button>
        {state.ok && <span className="text-sm text-green-600">Saved ✓</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
