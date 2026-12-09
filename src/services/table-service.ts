import "server-only";
import { prisma } from "@/lib/database/prisma";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { COOKIE, readCookie, setSessionCookie } from "@/lib/security/cookies";
import { signToken, verifyToken } from "@/lib/security/signed-token";
import { generateQrToken, hashQrToken, isWellFormedQrToken, qrUrl } from "@/features/tables/qr-token";

export type TableContext = { tableSessionId: string; tableId: string; tableNumber: number; expiresAt: Date };

/**
 * QR scan → verified table session.
 * The token is validated server-side; only its hash is looked up. The browser never sends
 * a table id: later requests carry a signed session cookie whose row is re-checked
 * (not revoked, not expired, QR not revoked, table still active) on every order.
 */
export async function startTableSession(token: string, now = new Date()): Promise<TableContext | null> {
  if (!isWellFormedQrToken(token)) return null;
  const qr = await prisma.qRToken.findUnique({ where: { tokenHash: hashQrToken(token) }, include: { table: true } });
  if (!qr || qr.revokedAt || qr.table.status !== "ACTIVE") return null;

  const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
  const hours = settings?.tableSessionHours ?? 3;
  const expiresAt = new Date(now.getTime() + hours * 3_600_000);
  const session = await prisma.tableSession.create({ data: { tableId: qr.tableId, qrTokenId: qr.id, expiresAt } });

  const cookie = signToken(env().TABLE_SESSION_SECRET, { typ: "table", sid: session.id, exp: Math.floor(expiresAt.getTime() / 1000) }, now.getTime());
  await setSessionCookie(COOKIE.table, cookie, hours * 3600);
  return { tableSessionId: session.id, tableId: qr.tableId, tableNumber: qr.table.number, expiresAt };
}

export async function resolveTableSession(now = new Date()): Promise<TableContext | null> {
  const verified = verifyToken(env().TABLE_SESSION_SECRET, await readCookie(COOKIE.table), "table", now.getTime());
  if (!verified.ok) return null;
  const session = await prisma.tableSession.findUnique({
    where: { id: verified.claims.sid },
    include: { table: true, qrToken: { select: { revokedAt: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= now || session.qrToken.revokedAt || session.table.status !== "ACTIVE") return null;
  return { tableSessionId: session.id, tableId: session.tableId, tableNumber: session.table.number, expiresAt: session.expiresAt };
}

/**
 * Issues a new QR token for a table and revokes the previous one (and its sessions) in the
 * same transaction. The raw token is returned once, to render the printable code.
 */
export async function regenerateTableQr(tableId: string, actorUserId: string, ipHash: string | null) {
  const { token, hash, hint } = generateQrToken();
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    // Lock the table row so two admins cannot create two active codes at once.
    await tx.$queryRaw`SELECT "id" FROM "CoffeeTable" WHERE "id" = ${tableId}::uuid FOR UPDATE`;
    const previous = await tx.qRToken.findMany({ where: { tableId, revokedAt: null }, select: { id: true } });
    if (previous.length) {
      await tx.qRToken.updateMany({ where: { id: { in: previous.map((p) => p.id) } }, data: { revokedAt: now } });
      await tx.tableSession.updateMany({ where: { qrTokenId: { in: previous.map((p) => p.id) }, revokedAt: null }, data: { revokedAt: now } });
    }
    await tx.qRToken.create({ data: { tableId, tokenHash: hash, tokenHint: hint, createdByUserId: actorUserId } });
    await audit({ actorUserId, action: "table.qr_regenerated", entityType: "CoffeeTable", entityId: tableId, metadata: { revoked: previous.length, hint }, ipHash }, tx);
  });
  return { token, url: qrUrl(env().APP_URL, token), hint };
}

export async function revokeTableQr(tableId: string, actorUserId: string, ipHash: string | null): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const active = await tx.qRToken.findMany({ where: { tableId, revokedAt: null }, select: { id: true } });
    await tx.qRToken.updateMany({ where: { tableId, revokedAt: null }, data: { revokedAt: now } });
    await tx.tableSession.updateMany({ where: { qrTokenId: { in: active.map((a) => a.id) }, revokedAt: null }, data: { revokedAt: now } });
    await audit({ actorUserId, action: "table.qr_revoked", entityType: "CoffeeTable", entityId: tableId, ipHash }, tx);
  });
}
