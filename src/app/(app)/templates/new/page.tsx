import { requireAdmin } from "@/lib/guards";
import { PageHeader } from "@/components/ui/primitives";
import { TEMPLATE_DEFAULTS } from "@/domain/templates/schema";
import { getSport, sportMeta } from "@/lib/club";
import { TemplateForm } from "../TemplateForm";
import { createTemplate } from "../actions";

export default async function NewTemplatePage() {
  await requireAdmin();
  const meta = sportMeta(await getSport());

  // Tennis: default to a standard set and rank by matches won (pointsPerWin = 1).
  const defaults = meta.setScoring
    ? {
        ...TEMPLATE_DEFAULTS,
        gameTo: meta.defaultGameTo,
        pointsPerWin: 1,
        pointsPerLoss: 0,
      }
    : TEMPLATE_DEFAULTS;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New template" description="Define a reusable tournament blueprint." />
      <TemplateForm
        action={createTemplate}
        defaults={defaults}
        submitLabel="Create template"
        scoring={{
          setScoring: meta.setScoring,
          targetLabel: meta.targetLabel,
          targetHint: meta.targetHint,
        }}
      />
    </div>
  );
}
