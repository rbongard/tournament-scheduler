"use client";

import { useActionState } from "react";
import { Button, Label, Select } from "@/components/ui/primitives";
import { updateClubSettings, type SettingsState } from "./actions";

export function SettingsForm({
  current,
  zones,
}: {
  current: string;
  zones: string[];
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    updateClubSettings,
    {},
  );

  // Include the current value even if it isn't in the curated list.
  const options = zones.includes(current) ? zones : [current, ...zones];

  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Label hint="All tournament dates and times are entered and shown in this zone.">
        Club timezone
        <Select name="timezone" defaultValue={current}>
          {options.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      </Label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
        {state.ok && <span className="text-sm text-green-600">Saved ✓</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
