import { ApiError, json, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { assertSameOrigin, ipHash } from "@/lib/security/request";
import { uuidSchema } from "@/lib/validation/schemas";
import { reconcilePayment } from "@/services/payment-service";

export const dynamic = "force-dynamic";

/** POST /api/admin/payments/:id/reconcile — re-sync one payment from Stripe (missed webhook recovery). */
export const POST = route("admin.payment.reconcile", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const staff = await requireStaffApi("payments:view");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "PAYMENT_NOT_FOUND");
  const result = await reconcilePayment(id);
  await audit({ actorUserId: staff.userId, action: "payment.reconciled", entityType: "Payment", entityId: id, metadata: result, ipHash: ipHash(req.headers) });
  return json(result);
});
