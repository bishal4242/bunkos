import QRCode from "qrcode";
import { ApiError, json, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
import { assertSameOrigin, ipHash } from "@/lib/security/request";
import { uuidSchema } from "@/lib/validation/schemas";
import { regenerateTableQr, revokeTableQr } from "@/services/table-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/tables/:id/qr — generate a new QR code for a table (revokes the old one).
 * The raw token exists only in this response (SVG + PNG for printing); it is never stored.
 */
export const POST = route("admin.table.qr", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const staff = await requireStaffApi("tables:manage");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "TABLE_NOT_FOUND");
  const table = await prisma.coffeeTable.findUnique({ where: { id } });
  if (!table) throw new ApiError(404, "TABLE_NOT_FOUND");

  const { url, hint } = await regenerateTableQr(id, staff.userId, ipHash(req.headers));
  const options = { errorCorrectionLevel: "M" as const, margin: 2, color: { dark: "#1F1A17", light: "#FFFFFF" } };
  const [svg, png] = await Promise.all([QRCode.toString(url, { ...options, type: "svg" }), QRCode.toDataURL(url, { ...options, width: 1024 })]);
  return json({ tableNumber: table.number, hint, svg, png });
});

/** DELETE — revoke the table's QR code (e.g. a printed card was stolen). */
export const DELETE = route("admin.table.qr.revoke", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const staff = await requireStaffApi("tables:manage");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "TABLE_NOT_FOUND");
  await revokeTableQr(id, staff.userId, ipHash(req.headers));
  return json({ ok: true });
});
