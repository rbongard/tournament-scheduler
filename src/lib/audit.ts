import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Best-effort audit trail (DESIGN.md §12). Records who did what to which entity.
 * Never throws — auditing must not break the action it accompanies.
 */
export async function writeAudit(args: {
  actorId?: string | null;
  entity: string;
  entityId: string;
  action: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: args.actorId ?? null,
        entity: args.entity,
        entityId: args.entityId,
        action: args.action,
        before: args.before,
        after: args.after,
      },
    });
  } catch (e) {
    console.error("[audit] failed to write", e);
  }
}
