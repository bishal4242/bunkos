import { ApiError, json, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { assertSameOrigin, ipHash } from "@/lib/security/request";
import { uuidSchema } from "@/lib/validation/schemas";
import { retryPendingRefund } from "@/services/payment-service";

export const dynamic = "force-dynamic";

export const POST = route("admin.refund.retry", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const staff = await requireStaffApi("refunds:create");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "REFUND_NOT_FOUND");
  await retryPendingRefund(id);
  await audit({ actorUserId: staff.userId, action: "refund.retried", entityType: "Refund", entityId: id, ipHash: ipHash(req.headers) });
  return json({ ok: true });
});
