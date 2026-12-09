import { json, readJson, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { assertJson, assertSameOrigin, ipHash } from "@/lib/security/request";
import { refundSchema } from "@/lib/validation/schemas";
import { createRefund } from "@/services/payment-service";

export const dynamic = "force-dynamic";

/** POST /api/admin/refunds { paymentId, amountCents, reason } — partial or full refund (ADMIN/OWNER with MFA). */
export const POST = route("admin.refund.create", async (req: Request) => {
  assertSameOrigin(req);
  assertJson(req);
  const staff = await requireStaffApi("refunds:create");
  const input = refundSchema.parse(await readJson(req));
  const result = await createRefund(input, staff, ipHash(req.headers));
  return json(result, { status: 201 });
});
