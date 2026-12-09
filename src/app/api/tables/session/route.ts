import { json, route } from "@/lib/http";
import { resolveTableSession } from "@/services/table-service";

export const dynamic = "force-dynamic";

/** GET /api/tables/session — which verified table (if any) this browser is seated at. */
export const GET = route("tables.session", async () => {
  const table = await resolveTableSession();
  return json(table ? { tableNumber: table.tableNumber, expiresAt: table.expiresAt.toISOString() } : { tableNumber: null });
});
