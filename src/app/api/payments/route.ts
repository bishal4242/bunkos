import { z } from "zod";
import { json, readJson, route } from "@/lib/http";
import { assertJson, assertSameOrigin, ipHash } from "@/lib/security/request";
import { enforce } from "@/lib/security/rate-limit";
import { authorizeCustomerOrder } from "@/services/order-service";
import { ensurePaymentIntent } from "@/services/payment-service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ orderId: z.string().uuid() }).strict();

/**
 * POST /api/payments — (re)obtain the PaymentIntent client secret for an existing unpaid order,
 * e.g. after a Stripe outage or a page reload. Deliberately NOT gated by guest Wi-Fi so that a
 * customer whose Wi-Fi dropped can still complete an order they already created.
 */
export const POST = route("payments.intent", async (req: Request) => {
  assertSameOrigin(req);
  assertJson(req);
  await enforce("paymentRetry", ipHash(req.headers));
  const { orderId } = bodySchema.parse(await readJson(req));
  await authorizeCustomerOrder(orderId, req.headers.get("x-order-token"));
  const intent = await ensurePaymentIntent(orderId);
  return json({ clientSecret: intent.clientSecret, amountCents: intent.amountCents });
});
