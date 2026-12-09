import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/http";

let client: Stripe | undefined;

/**
 * Server-side Stripe client. The API version is the one pinned by the installed
 * `stripe` package; upgrade deliberately and re-run the webhook tests.
 */
export function stripe(): Stripe {
  const key = env().STRIPE_SECRET_KEY;
  // Payments not connected yet: ordering shows "payment unavailable", orders are kept.
  if (!key) throw new ApiError(503, "PAYMENT_PROVIDER_UNAVAILABLE");
  client ??= new Stripe(key, {
    maxNetworkRetries: 2,
    timeout: 15_000,
    appInfo: { name: "BUNA OS", version: "0.1.0" },
  });
  return client;
}
