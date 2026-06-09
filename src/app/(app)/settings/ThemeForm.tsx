"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/primitives";
import { updateTheme, type SettingsState } from "./actions";

function Swatch({
  name,
  label,
  hint,
  value,
}: {
  name: string;
  label: string;
  hint: string;
  value: string;
}) {
  return (
    <label className="flex items-center gap-3">
      <input
        type="color"
        name={name}
        defaultValue={value}
        className="h-10 w-12 cursor-pointer rounded border border-gray-300 bg-white p-0.5"
      />
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-xs text-gray-500">{hint}</span>
      </span>
    </label>
  );
}

export function ThemeForm({
  primary,
  secondary,
  accent,
}: {
  primary: string;
  secondary: string;
  accent: string;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    updateTheme,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Swatch name="primaryColor" label="Primary" hint="Buttons & links" value={primary} />
        <Swatch name="secondaryColor" label="Secondary" hint="Headings" value={secondary} />
        <Swatch name="accentColor" label="Accent" hint="Highlights" value={accent} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save colors"}
        </Button>
        {state.ok && <span className="text-sm text-green-600">Saved ✓ — refresh to see it everywhere</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
