import { z } from "zod";
import { ApiError, json, readJson, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { assertJson, assertSameOrigin } from "@/lib/security/request";
import { uuidSchema } from "@/lib/validation/schemas";
import { reportUnavailableItem } from "@/services/order-service";

export const dynamic = "force-dynamic";

const body = z.object({ note: z.string().trim().max(200).optional() }).strict();

/** POST /api/kitchen/items/:id/unavailable — flags the order for a manager and stops selling the product. */
export const POST = route("kitchen.unavailable", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  assertJson(req);
  const staff = await requireStaffApi("orders:report_unavailable");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) throw new ApiError(404, "ITEM_NOT_FOUND");
  const { note } = body.parse(await readJson(req));
  await reportUnavailableItem(id, staff, note);
  return json({ ok: true });
});
