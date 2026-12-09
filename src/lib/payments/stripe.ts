import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";

let client: Stripe | undefined;

/**
 * Server-side Stripe client. The API version is the one pinned by the installed
 * `stripe` package; upgrade deliberately and re-run the webhook tests.
 */
export function stripe(): Stripe {
  client ??= new Stripe(env().STRIPE_SECRET_KEY, {
    maxNetworkRetries: 2,
    timeout: 15_000,
    appInfo: { name: "BUNA OS", version: "0.1.0" },
  });
  return client;
}
