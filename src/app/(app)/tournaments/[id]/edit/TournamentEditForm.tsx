"use client";

import { useActionState } from "react";
import { Button, Input, Label, Select, Card } from "@/components/ui/primitives";
import { CancelLink } from "@/components/ui/CancelLink";
import { updateTournament, type FormState } from "../../actions";

export interface EditDefaults {
  groupId: string;
  title: string;
  startsAt: string;
  venue: string;
  address: string;
  courtCount: number;
  signupOpensAt: string;
  signupClosesAt: string;
}

export function TournamentEditForm({
  id,
  defaults,
  groups,
  timezone,
  futureInSeries = 0,
}: {
  id: string;
  defaults: EditDefaults;
  groups: { id: string; name: string }[];
  timezone: string;
  futureInSeries?: number;
}) {
  const action = updateTournament.bind(null, id);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    {},
  );

  return (
    <form action={formAction}>
      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Label>
            Title
            <Input name="title" defaultValue={defaults.title} required />
          </Label>
          <Label hint="The season this tournament belongs to.">
            Group
            <Select name="groupId" required defaultValue={defaults.groupId}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label hint={`Club time (${timezone.replace(/_/g, " ")}).`}>
            Date &amp; time
            <Input
              name="startsAt"
              type="datetime-local"
              defaultValue={defaults.startsAt}
              required
            />
          </Label>
          <Label>
            Courts
            <Input
              name="courtCount"
              type="number"
              min={1}
              defaultValue={defaults.courtCount}
            />
          </Label>
          <Label>
            Venue
            <Input name="venue" defaultValue={defaults.venue} />
          </Label>
          <Label>
            Address
            <Input name="address" defaultValue={defaults.address} />
          </Label>
        </div>

        <fieldset className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
          <legend className="text-sm font-medium text-ink">Signup window</legend>
          <Label hint="When members can start signing up.">
            Signup opens
            <Input
              name="signupOpensAt"
              type="datetime-local"
              defaultValue={defaults.signupOpensAt}
            />
          </Label>
          <Label hint="After this, self-signup closes.">
            Signup closes
            <Input
              name="signupClosesAt"
              type="datetime-local"
              defaultValue={defaults.signupClosesAt}
            />
          </Label>
        </fieldset>

        {futureInSeries > 0 && (
          <label className="flex items-center gap-2 border-t border-gray-100 pt-4 text-sm">
            <input type="checkbox" name="applyToSeries" className="accent-royal" />
            Also apply title, venue &amp; courts to the {futureInSeries} later
            tournament{futureInSeries === 1 ? "" : "s"} in this series (their dates
            stay the same)
          </label>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
          <CancelLink href={`/tournaments/${id}`} />
          {state.error && (
            <span className="text-sm text-red-600">{state.error}</span>
          )}
        </div>
      </Card>
    </form>
  );
}
