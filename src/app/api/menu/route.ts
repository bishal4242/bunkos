import { json, route } from "@/lib/http";
import { loadPublishedMenu } from "@/services/menu-service";
import { getServiceState } from "@/services/settings-service";

export const dynamic = "force-dynamic";

/** Public menu: published categories/products only. Prices shown here are informative; orders are re-priced server-side. */
export const GET = route("menu.get", async () => {
  const [categories, state] = await Promise.all([loadPublishedMenu(), getServiceState()]);
  // Not cached: availability and opening state change during service.
  return json({ categories, shopOpen: state.shopOpen, kitchenOpen: state.kitchenOpen, acceptOrders: state.settings.acceptOrders });
});
