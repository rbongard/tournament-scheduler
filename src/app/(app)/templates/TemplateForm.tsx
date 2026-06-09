"use client";

import { useActionState } from "react";
import { Button, Input, Label, Select, Card } from "@/components/ui/primitives";
import { CancelLink } from "@/components/ui/CancelLink";
import {
  type TemplateInput,
  FORMAT_TYPES,
  SCORING_TYPES,
  TIE_BREAKERS,
} from "@/domain/templates/schema";
import type { TemplateState } from "./actions";

type Action = (prev: TemplateState, fd: FormData) => Promise<TemplateState>;

const FORMAT_LABELS: Record<string, string> = {
  INDIVIDUAL_ROUND_ROBIN: "Individual round robin (rotating partners, doubles)",
  FIXED_PARTNER_ROUND_ROBIN: "Fixed-partner round robin (fixed teams, doubles)",
  SINGLES_ROUND_ROBIN: "Singles round robin (1v1)",
};

export function TemplateForm({
  action,
  defaults,
  submitLabel,
  scoring,
}: {
  action: Action;
  defaults: TemplateInput;
  submitLabel: string;
  scoring: { setScoring: boolean; targetLabel: string; targetHint: string };
}) {
  const [state, formAction, pending] = useActionState<TemplateState, FormData>(
    action,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Format</h2>
        <Label>
          Template name
          <Input name="name" defaultValue={defaults.name} required />
        </Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label>
            Format
            <Select name="formatType" defaultValue={defaults.formatType}>
              {FORMAT_TYPES.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </option>
              ))}
            </Select>
          </Label>
          <Label hint="Times each player meets every other (partner in doubles, opponent in singles). 1 = short.">
            Cycles
            <Input
              name="partnerCycles"
              type="number"
              min={1}
              max={10}
              defaultValue={defaults.partnerCycles}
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
            Min players
            <Input
              name="minPlayers"
              type="number"
              min={4}
              defaultValue={defaults.minPlayers}
            />
          </Label>
          <Label>
            Max players
            <Input
              name="maxPlayers"
              type="number"
              min={4}
              defaultValue={defaults.maxPlayers}
            />
          </Label>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Capacity &amp; alternates</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Label hint="Alternate slots (e.g. 1–2).">
            Alternate slots
            <Input
              name="alternateSlots"
              type="number"
              min={0}
              max={5}
              defaultValue={defaults.alternateSlots}
            />
          </Label>
          <Label hint="Minutes before alt #2 is offered.">
            Alt #2 delay (min)
            <Input
              name="alt2DelayMinutes"
              type="number"
              min={0}
              defaultValue={defaults.alt2DelayMinutes}
            />
          </Label>
          <Label hint="How long an alternate has to accept.">
            Offer expiry (min)
            <Input
              name="offerExpiryMinutes"
              type="number"
              min={5}
              defaultValue={defaults.offerExpiryMinutes}
            />
          </Label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="waitlistEnabled"
            defaultChecked={defaults.waitlistEnabled}
            className="accent-royal"
          />
          Enable waitlist after alternates fill
        </label>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Scoring</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Label hint={scoring.targetHint}>
            {scoring.targetLabel}
            <Input name="gameTo" type="number" min={1} defaultValue={defaults.gameTo} />
          </Label>
          <Label>
            Win by
            <Input name="winBy" type="number" min={1} defaultValue={defaults.winBy} />
          </Label>
          {scoring.setScoring ? (
            // Tennis has no rally/side-out concept — keep the stored value, hide the field.
            <input type="hidden" name="scoringType" value={defaults.scoringType} />
          ) : (
            <Label>
              Scoring type
              <Select name="scoringType" defaultValue={defaults.scoringType}>
                {SCORING_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Label>
          )}
          <Label>
            Points per win
            <Input
              name="pointsPerWin"
              type="number"
              min={0}
              defaultValue={defaults.pointsPerWin}
            />
          </Label>
          <Label>
            Points per loss
            <Input
              name="pointsPerLoss"
              type="number"
              min={0}
              defaultValue={defaults.pointsPerLoss}
            />
          </Label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink">
            Tie-breakers (in order)
          </legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {TIE_BREAKERS.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={`tb_${t}`}
                  defaultChecked={defaults.tieBreakers.includes(t)}
                  className="accent-royal"
                />
                {t.replace(/_/g, " ").toLowerCase()}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold text-navy">Reminders &amp; signup</h2>
        <Label hint="Comma-separated offsets before start, e.g. 24h, 6h, 1h.">
          Reminder cadence
          <Input
            name="reminderOffsets"
            defaultValue={defaults.reminderOffsets.join(", ")}
            placeholder="24h, 6h"
          />
        </Label>
        <div className="grid gap-4 sm:grid-cols-3">
          <Label hint="When signup opens before start.">
            Signup opens
            <Input name="signupOpensOffset" defaultValue={defaults.signupOpensOffset} />
          </Label>
          <Label hint="When signup closes before start.">
            Signup closes
            <Input name="signupClosesOffset" defaultValue={defaults.signupClosesOffset} />
          </Label>
          <Label hint="No self-withdraw inside this window.">
            Self-withdraw deadline
            <Input
              name="selfWithdrawDeadline"
              defaultValue={defaults.selfWithdrawDeadline}
            />
          </Label>
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <CancelLink href="/templates" />
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}
