/**
 * Pure rules for applying Stripe PaymentIntent events to a local Payment.
 * Stripe may deliver events late, twice, or out of order; these rules make
 * processing idempotent and monotonic (a SUCCEEDED payment never regresses).
 */

export type PaymentStatus = "REQUIRES_PAYMENT" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export type IntentEvent =
  | "payment_intent.processing"
  | "payment_intent.succeeded"
  | "payment_intent.payment_failed"
  | "payment_intent.canceled"
  | "payment_intent.requires_action";

const TARGET: Record<IntentEvent, PaymentStatus> = {
  "payment_intent.processing": "PROCESSING",
  "payment_intent.succeeded": "SUCCEEDED",
  "payment_intent.payment_failed": "FAILED",
  "payment_intent.canceled": "CANCELLED",
  "payment_intent.requires_action": "REQUIRES_PAYMENT",
};

const TERMINAL: PaymentStatus[] = ["SUCCEEDED", "CANCELLED"];

export type PaymentDecision =
  | { action: "update"; to: PaymentStatus }
  | { action: "ignore"; reason: "terminal" | "same_status" }
  | { action: "reject"; reason: "amount_mismatch" | "currency_mismatch" };

export function decidePaymentUpdate(input: {
  current: PaymentStatus;
  event: IntentEvent;
  expectedAmountCents: number;
  receivedAmountCents: number;
  currency: string;
}): PaymentDecision {
  const to = TARGET[input.event];
  if (input.event === "payment_intent.succeeded") {
    if (input.currency.toLowerCase() !== "eur") return { action: "reject", reason: "currency_mismatch" };
    if (input.receivedAmountCents !== input.expectedAmountCents) return { action: "reject", reason: "amount_mismatch" };
  }
  if (input.current === to) return { action: "ignore", reason: "same_status" };
  if (TERMINAL.includes(input.current)) return { action: "ignore", reason: "terminal" };
  // A failed attempt can be retried by the customer on the same PaymentIntent, so FAILED is not terminal.
  return { action: "update", to };
}

export function isIntentEvent(type: string): type is IntentEvent {
  return type in TARGET;
}

/** Remaining refundable amount, counting pending refunds so concurrent requests cannot over-refund. */
export function refundableCents(amountCents: number, refunds: { amountCents: number; status: "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED" }[]): number {
  const committed = refunds.filter((r) => r.status === "PENDING" || r.status === "SUCCEEDED").reduce((s, r) => s + r.amountCents, 0);
  return Math.max(0, amountCents - committed);
}

export function mapStripeRefundStatus(status: string | null | undefined): "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED" {
  switch (status) {
    case "succeeded":
      return "SUCCEEDED";
    case "failed":
      return "FAILED";
    case "canceled":
      return "CANCELLED";
    default:
      return "PENDING"; // pending, requires_action
  }
}
