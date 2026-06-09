import Link from "next/link";
import { requireAdmin } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader, Button, Badge } from "@/components/ui/primitives";
import { DeleteTemplateButton } from "./DeleteTemplateButton";

export default async function TemplatesPage() {
  await requireAdmin();
  const templates = await prisma.tournamentTemplate.findMany({
    where: { archived: false },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { tournaments: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Templates"
        description="Reusable blueprints for tournaments."
        action={
          <Link href="/templates/new">
            <Button>New template</Button>
          </Link>
        }
      />

      {templates.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">
            No templates yet.{" "}
            <Link href="/templates/new" className="text-royal hover:underline">
              Create your first →
            </Link>
          </p>
        </Card>
      ) : (
        <div className="grid gap-4">
          {templates.map((t) => (
            <Card key={t.id} className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-navy">{t.name}</h2>
                  <Badge className="bg-royal/10 text-royal">
                    {t.partnerCycles}× cycle
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-gray-600">
                  {t.minPlayers}–{t.maxPlayers} players · {t.courtCount} court
                  {t.courtCount === 1 ? "" : "s"} · to {t.gameTo} · {t.alternateSlots}{" "}
                  alt{t.alternateSlots === 1 ? "" : "s"} ·{" "}
                  {t._count.tournaments} tournament
                  {t._count.tournaments === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/templates/${t.id}`}>
                  <Button variant="secondary" className="px-3 py-1 text-xs">
                    Edit
                  </Button>
                </Link>
                <DeleteTemplateButton id={t.id} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
