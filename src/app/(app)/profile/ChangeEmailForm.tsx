"use client";

import { useActionState } from "react";
import { Button, Input, Card } from "@/components/ui/primitives";
import { requestMyEmailChange, type EmailChangeFormState } from "./actions";

export function ChangeEmailForm({ currentEmail }: { currentEmail: string }) {
  const [state, action, pending] = useActionState<EmailChangeFormState, FormData>(
    requestMyEmailChange,
    {},
  );

  return (
    <Card className="flex max-w-md flex-col gap-3">
      <div>
        <h2 className="font-semibold text-navy">Email address</h2>
        <p className="mt-1 text-sm text-gray-600">
          You sign in as <span className="font-medium text-ink">{currentEmail}</span>.
          Changing it sends a confirmation link to the new address — nothing
          changes until you click it.
        </p>
      </div>
      <form action={action} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col text-sm font-medium text-ink">
          New email
          <Input
            name="email"
            type="email"
            placeholder="you@example.com"
            className="mt-1"
            required
          />
        </label>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send confirmation"}
        </Button>
      </form>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && state.message && (
        <p className="text-sm text-green-700">{state.message}</p>
      )}
    </Card>
  );
}
