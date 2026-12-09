import { ApiError, json, route } from "@/lib/http";
import { ipHash } from "@/lib/security/request";
import { enforce } from "@/lib/security/rate-limit";
import { uuidSchema } from "@/lib/validation/schemas";
import { getCustomerOrder } from "@/services/order-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/orders/:id — customer order tracking. Requires the X-Order-Token returned at
 * creation (kept in the customer's browser). Not gated by guest Wi-Fi: customers can
 * follow their order after leaving the network.
 */
export const GET = route("orders.get", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "ORDER_NOT_FOUND");
  await enforce("orderRead", ipHash(req.headers));
  const order = await getCustomerOrder(id, req.headers.get("x-order-token"));
  return json(order);
});
