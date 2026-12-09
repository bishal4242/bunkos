import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "@/lib/database/prisma";

export type AuditEntry = {
  actorUserId: string | null;
  action: string; // e.g. "product.price_changed", "refund.created"
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipHash?: string | null;
};

/** Append-only audit trail (UPDATE/DELETE are blocked by a database trigger). */
export async function audit(entry: AuditEntry, tx: Tx | typeof prisma = prisma): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      ipHash: entry.ipHash ?? null,
    },
  });
}
