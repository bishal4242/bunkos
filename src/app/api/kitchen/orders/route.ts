import { json, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { listKitchenOrders } from "@/services/order-service";

export const dynamic = "force-dynamic";

/** GET /api/kitchen/orders — active paid orders (+ last 3 h of completed) for the kitchen board. */
export const GET = route("kitchen.list", async () => {
  await requireStaffApi("kitchen:view");
  return json({ orders: await listKitchenOrders(), serverTime: new Date().toISOString() });
});
