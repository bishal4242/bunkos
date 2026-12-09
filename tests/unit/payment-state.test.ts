import { describe, expect, it } from "vitest";
import { decidePaymentUpdate, mapStripeRefundStatus, refundableCents } from "@/features/payments/payment-state";

const base = { expectedAmountCents: 1250, receivedAmountCents: 1250, currency: "eur" };

describe("decidePaymentUpdate", () => {
  it("marks a payment succeeded when amount and currency match", () => {
    expect(decidePaymentUpdate({ ...base, current: "REQUIRES_PAYMENT", event: "payment_intent.succeeded" })).toEqual({ action: "update", to: "SUCCEEDED" });
  });

  it("rejects a success whose amount differs from the server-computed total (tampering)", () => {
    expect(decidePaymentUpdate({ ...base, receivedAmountCents: 1, current: "REQUIRES_PAYMENT", event: "payment_intent.succeeded" })).toEqual({
      action: "reject",
      reason: "amount_mismatch",
    });
    expect(decidePaymentUpdate({ ...base, currency: "usd", current: "REQUIRES_PAYMENT", event: "payment_intent.succeeded" })).toEqual({
      action: "reject",
      reason: "currency_mismatch",
    });
  });

  it("is idempotent for duplicate deliveries", () => {
    expect(decidePaymentUpdate({ ...base, current: "SUCCEEDED", event: "payment_intent.succeeded" })).toEqual({ action: "ignore", reason: "same_status" });
  });

  it("never regresses a succeeded payment when events arrive out of order", () => {
    expect(decidePaymentUpdate({ ...base, current: "SUCCEEDED", event: "payment_intent.processing" })).toEqual({ action: "ignore", reason: "terminal" });
    expect(decidePaymentUpdate({ ...base, current: "SUCCEEDED", event: "payment_intent.payment_failed" })).toEqual({ action: "ignore", reason: "terminal" });
  });

  it("allows a retry to succeed after a failed attempt", () => {
    expect(decidePaymentUpdate({ ...base, current: "FAILED", event: "payment_intent.succeeded" })).toEqual({ action: "update", to: "SUCCEEDED" });
  });

  it("handles delayed confirmation (processing → succeeded)", () => {
    expect(decidePaymentUpdate({ ...base, current: "REQUIRES_PAYMENT", event: "payment_intent.processing" })).toEqual({ action: "update", to: "PROCESSING" });
    expect(decidePaymentUpdate({ ...base, current: "PROCESSING", event: "payment_intent.succeeded" })).toEqual({ action: "update", to: "SUCCEEDED" });
  });
});

describe("refunds", () => {
  it("counts pending refunds against the refundable amount", () => {
    expect(refundableCents(1000, [])).toBe(1000);
    expect(
      refundableCents(1000, [
        { amountCents: 300, status: "SUCCEEDED" },
        { amountCents: 200, status: "PENDING" },
        { amountCents: 500, status: "FAILED" },
      ]),
    ).toBe(500);
    expect(refundableCents(1000, [{ amountCents: 1000, status: "SUCCEEDED" }])).toBe(0);
  });

  it("maps Stripe refund statuses", () => {
    expect(mapStripeRefundStatus("succeeded")).toBe("SUCCEEDED");
    expect(mapStripeRefundStatus("pending")).toBe("PENDING");
    expect(mapStripeRefundStatus("requires_action")).toBe("PENDING");
    expect(mapStripeRefundStatus("failed")).toBe("FAILED");
    expect(mapStripeRefundStatus("canceled")).toBe("CANCELLED");
  });
});
