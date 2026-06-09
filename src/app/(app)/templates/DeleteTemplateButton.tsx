"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { deleteTemplate } from "./actions";

export function DeleteTemplateButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="flex items-center gap-2">
      <Button
        variant="ghost"
        className="px-2 py-1 text-xs text-red-600"
        disabled={pending}
        onClick={() => {
          if (!confirm("Delete this template?")) return;
          setError(null);
          start(async () => {
            try {
              await deleteTemplate(id);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not delete");
            }
          });
        }}
      >
        Delete
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
