"use client";

import { useActionState, useEffect, useState } from "react";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { ClubLogo } from "@/components/ClubLogo";
import { CLUB_NAME_FONTS, clubFont, clubFontHref } from "@/lib/fonts";
import { updateBranding, type SettingsState } from "./actions";

export function BrandingForm({
  defaultName,
  logoSrc,
  logoSize,
  clubNameFont,
}: {
  defaultName: string;
  logoSrc: string;
  logoSize: number;
  clubNameFont: string;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    updateBranding,
    {},
  );
  const [size, setSize] = useState(logoSize);
  const [name, setName] = useState(defaultName);
  const [font, setFont] = useState(clubNameFont);

  // Load the previewed font's stylesheet on demand (client-side only) so the
  // preview reflects any pick without server-rendering <link> tags in the body.
  useEffect(() => {
    const href = clubFontHref(font);
    if (href && !document.querySelector(`link[data-clubfont][href="${href}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.clubfont = "1";
      document.head.appendChild(link);
    }
  }, [font]);

  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <Label hint="Shown in the menu, emails, and printouts.">
        Club name
        <Input
          name="clubName"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={80}
        />
      </Label>

      <Label hint="Font for the club-name wordmark (menu, landing, emails).">
        Club name font
        <Select name="clubNameFont" value={font} onChange={(e) => setFont(e.target.value)}>
          {Object.entries(CLUB_NAME_FONTS).map(([key, f]) => (
            <option key={key} value={key}>
              {f.label}
            </option>
          ))}
        </Select>
      </Label>
      <div className="rounded-md border border-gray-200 bg-white px-3 py-2">
        <p className="text-xs text-gray-400">Wordmark preview</p>
        <p
          className="text-xl font-semibold text-navy"
          style={{ fontFamily: clubFont(font).stack }}
        >
          {name || "Your Club"}
        </p>
      </div>

      <div className="flex items-end gap-4">
        <div>
          <p className="mb-1 text-sm font-medium text-ink">Menu preview</p>
          <div className="flex h-[88px] items-center rounded-md border border-gray-200 p-2">
            <ClubLogo src={logoSrc} alt="Club logo" size={size} />
          </div>
        </div>
        <Label hint="PNG, JPEG or WebP · up to 4 MB. Use a large, square image.">
          Upload new logo
          <Input
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="cursor-pointer file:mr-3 file:rounded file:border-0 file:bg-royal file:px-3 file:py-1 file:text-white"
          />
        </Label>
      </div>

      <Label hint="How large the logo appears in the top menu.">
        Logo size — {size}px
        <input
          name="logoSize"
          type="range"
          min={32}
          max={120}
          step={4}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          className="mt-2 w-full accent-royal"
        />
      </Label>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save branding"}
        </Button>
        {state.ok && <span className="text-sm text-green-600">Saved ✓</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
