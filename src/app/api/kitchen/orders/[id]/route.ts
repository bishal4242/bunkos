import { ApiError, json, readJson, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { assertJson, assertSameOrigin } from "@/lib/security/request";
import { kitchenTransitionSchema, uuidSchema } from "@/lib/validation/schemas";
import { transitionOrder } from "@/services/order-service";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/kitchen/orders/:id  { to: "ACCEPTED" | "PREPARING" | "READY" | "COMPLETED" }
 * Staff can only move paid orders forward; prices and payments are not editable here.
 */
export const PATCH = route("kitchen.transition", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  assertJson(req);
  const staff = await requireStaffApi("orders:advance");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "ORDER_NOT_FOUND");
  const { to } = kitchenTransitionSchema.parse(await readJson(req));
  const result = await transitionOrder(id, to, staff);
  return json({ ok: true, from: result.from, to });
});
