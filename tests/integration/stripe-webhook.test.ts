import { beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { prisma } from "@/lib/database/prisma";
import { processStripeEvent } from "@/services/payment-service";
import { POST as webhookRoute } from "@/app/api/payments/webhook/route";
import { intentEvent, resetDatabase, seedPendingOrder } from "../helpers/db";

describe("Stripe webhook processing (real database)", () => {
  beforeEach(resetDatabase);

  it("marks the order PAID only after payment_intent.succeeded, assigns a collection number and an ETA", async () => {
    const { order, payment } = await seedPendingOrder({ type: "TAKEAWAY", totalCents: 1050 });
    expect(await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: 1050 }))).toBe("processed");
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true, statusEvents: true } });
    expect(after.status).toBe("PAID");
    expect(after.payment?.status).toBe("SUCCEEDED");
    expect(after.collectionNumber).toBe(1);
    expect(after.paidAt).not.toBeNull();
    expect(after.estimatedReadyAt).not.toBeNull();
    expect(after.statusEvents.some((e) => e.toStatus === "PAID" && e.actor === "stripe")).toBe(true);
  });

  it("acknowledges duplicate deliveries without reprocessing", async () => {
    const { payment } = await seedPendingOrder();
    const event = intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents });
    expect(await processStripeEvent(event)).toBe("processed");
    expect(await processStripeEvent(event)).toBe("duplicate");
    expect(await prisma.paymentEvent.count({ where: { stripeEventId: event.id } })).toBe(1);
  });

  it("handles the same event delivered concurrently (exactly-once effect)", async () => {
    const { order, payment } = await seedPendingOrder({ type: "TAKEAWAY" });
    const event = intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents });
    const outcomes = await Promise.allSettled(Array.from({ length: 5 }, () => processStripeEvent(event)));
    const values = outcomes.filter((o) => o.status === "fulfilled").map((o) => (o as PromiseFulfilledResult<string>).value);
    expect(values.filter((v) => v === "processed")).toHaveLength(1);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.collectionNumber).toBe(1);
    expect(await prisma.dailyCounter.findFirst({ where: { kind: "collection" } })).toMatchObject({ value: 1 });
  });

  it("gives concurrent takeaway orders distinct collection numbers", async () => {
    const seeded = [];
    for (let i = 0; i < 12; i++) seeded.push(await seedPendingOrder({ type: "TAKEAWAY" }));
    await Promise.all(seeded.map(({ payment }) => processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }))));
    const numbers = (await prisma.order.findMany({ select: { collectionNumber: true } })).map((o) => o.collectionNumber);
    expect(new Set(numbers).size).toBe(12);
    expect([...numbers].sort((a, b) => a! - b!)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });

  it("refuses to mark paid when Stripe's amount differs from the server total (tampering)", async () => {
    const { order, payment } = await seedPendingOrder({ totalCents: 1050 });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: 1, amount_received: 1 }));
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true } });
    expect(after.status).toBe("PENDING_PAYMENT");
    expect(after.payment?.status).toBe("REQUIRES_PAYMENT");
    expect(after.needsAttention).toBe(true);
  });

  it("keeps the order payable after a failed attempt, then accepts the retry", async () => {
    const { order, payment } = await seedPendingOrder();
    await processStripeEvent(intentEvent("payment_intent.payment_failed", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    let after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true } });
    expect(after.status).toBe("PENDING_PAYMENT");
    expect(after.payment?.status).toBe("FAILED");
    expect(after.payment?.failureCode).toBe("card_declined");
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true } });
    expect(after.status).toBe("PAID");
  });

  it("ignores out-of-order events after success (no regression)", async () => {
    const { order, payment } = await seedPendingOrder();
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    await processStripeEvent(intentEvent("payment_intent.processing", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payment: true } });
    expect(after.payment?.status).toBe("SUCCEEDED");
    expect(after.status).toBe("PAID");
  });

  it("cancels the order when the PaymentIntent is cancelled", async () => {
    const { order, payment } = await seedPendingOrder();
    await processStripeEvent(intentEvent("payment_intent.canceled", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("CANCELLED");
  });

  it("links a PaymentIntent through metadata when its id was never saved (crash between create and update)", async () => {
    const { order, payment } = await seedPendingOrder();
    await prisma.payment.update({ where: { id: payment.id }, data: { stripePaymentIntentId: null } });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: "pi_recovered_123", amount: payment.amountCents, metadata: { paymentId: payment.id, orderId: order.id } }));
    const after = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { order: true } });
    expect(after.stripePaymentIntentId).toBe("pi_recovered_123");
    expect(after.order.status).toBe("PAID");
  });

  it("flags an order that was paid after being cancelled instead of losing the payment", async () => {
    const { order, payment } = await seedPendingOrder();
    await prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.status).toBe("CANCELLED");
    expect(after.needsAttention).toBe(true);
  });

  it("decrements tracked stock and switches the product off at zero", async () => {
    const { payment, product } = await seedPendingOrder({ totalCents: 1050, trackStockQty: 2 });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: product.id } })).quantity).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).isAvailable).toBe(false);
  });

  it("marks the table occupied for a paid dine-in order", async () => {
    const { payment, table } = await seedPendingOrder({ type: "DINE_IN", tableNumber: 7 });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    expect((await prisma.coffeeTable.findUniqueOrThrow({ where: { id: table!.id } })).occupancy).toBe("OCCUPIED");
  });

  it("records partial and full refunds from Stripe events (including Dashboard refunds)", async () => {
    const { payment } = await seedPendingOrder({ totalCents: 1050 });
    await processStripeEvent(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const refundEvent = (id: string, amount: number, status: string) =>
      ({ id: `evt_${id}_${status}`, type: "refund.updated", livemode: false, data: { object: { object: "refund", id, amount, status, payment_intent: payment.stripePaymentIntentId, metadata: {}, reason: null } } }) as unknown as Stripe.Event;
    await processStripeEvent(refundEvent("re_1", 525, "succeeded"));
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).refundedCents).toBe(525);
    await processStripeEvent(refundEvent("re_2", 525, "pending"));
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).refundedCents).toBe(525);
    await processStripeEvent(refundEvent("re_2", 525, "succeeded"));
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).refundedCents).toBe(1050);
  });
});

describe("webhook endpoint signature verification", () => {
  beforeEach(resetDatabase);
  const stripe = new Stripe("sk_test_placeholder_for_offline_tests");

  const post = (body: string, signature?: string) =>
    webhookRoute(new Request("http://localhost/api/payments/webhook", { method: "POST", body, headers: signature ? { "stripe-signature": signature } : {} }));

  it("rejects requests without a signature", async () => {
    expect((await post("{}")).status).toBe(400);
  });

  it("rejects forged signatures", async () => {
    const { payment } = await seedPendingOrder();
    const body = JSON.stringify(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const forged = stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_attacker_secret" });
    expect((await post(body, forged)).status).toBe(400);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("REQUIRES_PAYMENT");
  });

  it("rejects replayed signatures older than the tolerance", async () => {
    const { payment } = await seedPendingOrder();
    const body = JSON.stringify(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const old = stripe.webhooks.generateTestHeaderString({ payload: body, secret: process.env.STRIPE_WEBHOOK_SECRET!, timestamp: Math.floor(Date.now() / 1000) - 3600 });
    expect((await post(body, old)).status).toBe(400);
  });

  it("accepts a correctly signed event and marks the order paid", async () => {
    const { order, payment } = await seedPendingOrder();
    const body = JSON.stringify(intentEvent("payment_intent.succeeded", { id: payment.stripePaymentIntentId!, amount: payment.amountCents }));
    const header = stripe.webhooks.generateTestHeaderString({ payload: body, secret: process.env.STRIPE_WEBHOOK_SECRET! });
    const res = await post(body, header);
    expect(res.status).toBe(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PAID");
  });
});
