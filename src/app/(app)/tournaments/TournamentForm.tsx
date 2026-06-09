"use client";

import { useActionState, useState } from "react";
import { Button, Input, Label, Select, Card } from "@/components/ui/primitives";
import { CancelLink } from "@/components/ui/CancelLink";
import { RECURRENCE_OPTIONS, type Recurrence } from "@/domain/tournaments/recurrence";
import { createTournament, type FormState } from "./actions";

export interface TemplateOption {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  courtCount: number;
}

export interface GroupOption {
  id: string;
  name: string;
}

export function TournamentForm({
  templates,
  groups,
  timezone,
}: {
  templates: TemplateOption[];
  groups: GroupOption[];
  timezone: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createTournament,
    {},
  );
  const [frequency, setFrequency] = useState<Recurrence>("NONE");

  return (
    <form action={action}>
      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Label>
            Template
            <Select name="templateId" required defaultValue={templates[0]?.id}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.minPlayers}–{t.maxPlayers} players)
                </option>
              ))}
            </Select>
          </Label>
          <Label hint="The season this tournament belongs to.">
            Group
            <Select name="groupId" required defaultValue={groups[0]?.id}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Label>
        </div>
        <Label>
          Title
          <Input name="title" required placeholder="Saturday Morning Mixer" />
        </Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label hint={`Club time (${timezone.replace(/_/g, " ")}).`}>
            Date &amp; time
            <Input name="startsAt" type="datetime-local" required />
          </Label>
          <Label hint="Overrides the template default.">
            Courts
            <Input
              name="courtCount"
              type="number"
              min={1}
              defaultValue={templates[0]?.courtCount ?? 1}
            />
          </Label>
          <Label>
            Venue
            <Input name="venue" placeholder="Club courts" />
          </Label>
          <Label>
            Address
            <Input name="address" placeholder="123 Court St, Toronto" />
          </Label>
        </div>

        <fieldset className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
          <legend className="text-sm font-medium text-ink">Repeat</legend>
          <Label hint="Create a recurring series with the same name & time.">
            Frequency
            <Select
              name="frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as Recurrence)}
            >
              {RECURRENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Label>
          {frequency !== "NONE" && (
            <Label hint="How many tournaments to create.">
              Occurrences
              <Input
                name="occurrences"
                type="number"
                min={1}
                max={52}
                defaultValue={4}
              />
            </Label>
          )}
        </fieldset>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending
              ? "Creating…"
              : frequency === "NONE"
                ? "Create tournament"
                : "Create series"}
          </Button>
          <CancelLink href="/tournaments" />
          {state.error && (
            <span className="text-sm text-red-600">{state.error}</span>
          )}
        </div>
        <p className="text-xs text-gray-500">
          Signup window is derived from the template. The tournament starts as a
          draft — publish it when you&apos;re ready for signups.
        </p>
      </Card>
    </form>
  );
}
