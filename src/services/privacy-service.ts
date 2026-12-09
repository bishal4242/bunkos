import "server-only";
import { prisma } from "@/lib/database/prisma";

/**
 * Data minimisation. BUNA OS collects no customer names, emails or phone numbers for ordering.
 * Personal-ish data: hashed IPs (rate limits, audit), hashed device refs (Wi-Fi sessions),
 * free-text order notes. Accounting records (orders, payments, refunds) are kept for the legal
 * period (10 years for accounting documents in France, Code de commerce L123-22); only the
 * free-text notes are erased after the configured retention period.
 */
export async function applyRetention(now = new Date()) {
  const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
  const days = settings?.retentionDays ?? 400;
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const sessionCutoff = new Date(now.getTime() - 30 * 86_400_000);

  const [notes, network, tables, privacy] = await prisma.$transaction([
    prisma.order.updateMany({ where: { createdAt: { lt: cutoff }, customerNote: { not: null } }, data: { customerNote: null } }),
    prisma.networkSession.deleteMany({ where: { expiresAt: { lt: sessionCutoff } } }),
    prisma.tableSession.deleteMany({ where: { expiresAt: { lt: sessionCutoff } } }),
    prisma.privacyRequest.deleteMany({ where: { status: { not: "OPEN" }, resolvedAt: { lt: cutoff } } }),
  ]);
  return { notesErased: notes.count, networkSessionsDeleted: network.count, tableSessionsDeleted: tables.count, privacyRequestsDeleted: privacy.count };
}
