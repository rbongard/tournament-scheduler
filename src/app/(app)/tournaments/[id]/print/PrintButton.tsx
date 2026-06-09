"use client";

import { Button } from "@/components/ui/primitives";

export function PrintButton() {
  return (
    <Button className="print:hidden" onClick={() => window.print()}>
      Print / Save PDF
    </Button>
  );
}
