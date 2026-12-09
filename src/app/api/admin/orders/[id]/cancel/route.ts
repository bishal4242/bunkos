import { ApiError, json, readJson, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/database/prisma";
import { assertJson, assertSameOrigin, ipHash } from "@/lib/security/request";
import { cancelOrderSchema, uuidSchema } from "@/lib/validation/schemas";
import { refundableCents } from "@/features/payments/payment-state";
import { transitionOrder } from "@/services/order-service";
import { createRefund } from "@/services/payment-service";

export const dynamic = "force-dynamic";

/** POST /api/admin/orders/:id/cancel { reason, refund } — managers only; refunds the remaining balance by default. */
export const POST = route("admin.order.cancel", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  assertJson(req);
  const staff = await requireStaffApi("orders:cancel");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "ORDER_NOT_FOUND");
  const { reason, refund } = cancelOrderSchema.parse(await readJson(req));

  await transitionOrder(id, "CANCELLED", staff, reason);

  let refundResult: { refundId: string; status: string } | null = null;
  if (refund) {
    if (!hasPermission(staff.role, "refunds:create")) throw new ApiError(403, "FORBIDDEN");
    const payment = await prisma.payment.findUnique({ where: { orderId: id }, include: { refunds: true } });
    if (payment?.status === "SUCCEEDED") {
      const amount = refundableCents(payment.amountCents, payment.refunds);
      if (amount > 0) refundResult = await createRefund({ paymentId: payment.id, amountCents: amount, reason: `Annulation : ${reason}` }, staff, ipHash(req.headers));
    }
  }
  return json({ ok: true, refund: refundResult });
});
