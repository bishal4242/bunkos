import Stripe from "stripe";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import { stripe } from "@/lib/payments/stripe";
import { processStripeEvent } from "@/services/payment-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/payments/webhook — the only path by which an order becomes PAID.
 * 1. Verify the Stripe-Signature header against the raw body (rejects forgeries and replays
 *    older than Stripe's 5-minute tolerance).
 * 2. Process once (deduplicated by event id inside the same DB transaction).
 * 3. Return 2xx only after the database commit; on error return 500 so Stripe retries.
 */
export async function POST(req: Request) {
  const webhookSecret = env().STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return NextResponse.json({ error: "PAYMENTS_NOT_CONFIGURED" }, { status: 503 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "MISSING_SIGNATURE" }, { status: 400 });

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(raw, signature, webhookSecret);
  } catch {
    log.warn("webhook_signature_invalid");
    return NextResponse.json({ error: "INVALID_SIGNATURE" }, { status: 400 });
  }

  try {
    const outcome = await processStripeEvent(event);
    log.info("webhook_processed", { eventId: event.id, type: event.type, outcome });
    return NextResponse.json({ received: true, outcome });
  } catch (error) {
    log.error("webhook_failed", { eventId: event.id, type: event.type, error });
    Sentry.captureException(error, { tags: { stripeEvent: event.type } });
    return NextResponse.json({ error: "PROCESSING_FAILED" }, { status: 500 });
  }
}
