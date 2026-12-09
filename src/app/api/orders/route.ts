import { ApiError, json, readJson, route } from "@/lib/http";
import { assertJson, assertSameOrigin, ipHash } from "@/lib/security/request";
import { enforce } from "@/lib/security/rate-limit";
import { createOrderSchema, idempotencyKeySchema } from "@/lib/validation/schemas";
import { createOrder } from "@/services/order-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/orders — create a PENDING_PAYMENT order and its PaymentIntent.
 * Headers: Idempotency-Key (UUID, one per checkout attempt), Content-Type: application/json.
 * Body: { type, lines[{productSlug, variantKey?, options?, quantity}], locale?, customerNote? }
 * The body cannot carry prices, totals, a table id or a status (rejected by the schema).
 */
export const POST = route("orders.create", async (req: Request) => {
  assertSameOrigin(req);
  assertJson(req);
  const key = idempotencyKeySchema.safeParse(req.headers.get("idempotency-key"));
  if (!key.success) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");

  const subject = ipHash(req.headers);
  await enforce("orderCreate", subject);
  await enforce("orderCreateDaily", subject);

  const input = createOrderSchema.parse(await readJson(req));
  const created = await createOrder(input, key.data);
  return json(created, { status: created.duplicate ? 200 : 201 });
});
