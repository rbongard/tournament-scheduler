import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/primitives";
import {
  type TemplateInput,
  TIE_BREAKERS,
} from "@/domain/templates/schema";
import { getSport, sportMeta } from "@/lib/club";
import { TemplateForm } from "../TemplateForm";
import { updateTemplate } from "../actions";

export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const t = await prisma.tournamentTemplate.findUnique({ where: { id } });
  if (!t) notFound();

  const cadence = Array.isArray(t.reminderCadence)
    ? (t.reminderCadence as { offset?: string }[])
    : [];
  const reminderOffsets = cadence
    .map((c) => c?.offset)
    .filter((o): o is string => Boolean(o));

  const tieBreakers = t.tieBreakers.filter(
    (x): x is (typeof TIE_BREAKERS)[number] =>
      (TIE_BREAKERS as readonly string[]).includes(x),
  );

  const defaults: TemplateInput = {
    name: t.name,
    formatType: t.formatType,
    partnerCycles: t.partnerCycles,
    minPlayers: t.minPlayers,
    maxPlayers: t.maxPlayers,
    courtCount: t.courtCount,
    alternateSlots: t.alternateSlots,
    waitlistEnabled: t.waitlistEnabled,
    alt2DelayMinutes: t.alt2DelayMinutes,
    offerExpiryMinutes: t.offerExpiryMinutes,
    gameTo: t.gameTo,
    winBy: t.winBy,
    scoringType: t.scoringType,
    pointsPerWin: t.pointsPerWin,
    pointsPerLoss: t.pointsPerLoss,
    tieBreakers: tieBreakers.length ? tieBreakers : ["POINT_DIFF"],
    reminderOffsets,
    signupOpensOffset: t.signupOpensOffset,
    signupClosesOffset: t.signupClosesOffset,
    selfWithdrawDeadline: t.selfWithdrawDeadline,
  };

  const action = updateTemplate.bind(null, id);
  const meta = sportMeta(await getSport());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Edit template" description={t.name} />
      <TemplateForm
        action={action}
        defaults={defaults}
        submitLabel="Save changes"
        scoring={{
          setScoring: meta.setScoring,
          targetLabel: meta.targetLabel,
          targetHint: meta.targetHint,
        }}
      />
    </div>
  );
}
