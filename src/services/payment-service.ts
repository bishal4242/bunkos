import "server-only";
import { Prisma } from "@prisma/client";
import Stripe from "stripe";
import { prisma, type Tx } from "@/lib/database/prisma";
import { ApiError } from "@/lib/http";
import { log } from "@/lib/logger";
import { audit } from "@/lib/audit";
import { stripe } from "@/lib/payments/stripe";
import { publishKitchenEvent, type KitchenEvent } from "@/lib/realtime/publish";
import { assertTransition, canTransition } from "@/features/orders/state-machine";
import { estimateReadyAt } from "@/features/orders/estimate";
import { decidePaymentUpdate, isIntentEvent, mapStripeRefundStatus, refundableCents, type IntentEvent } from "@/features/payments/payment-state";
import type { StaffContext } from "@/lib/auth/session";
import { nextDailyValue } from "./counters";

// ───────────────────────────── PaymentIntents ─────────────────────────────

/**
 * Creates (or re-uses) the Stripe PaymentIntent for an order. The amount always comes from
 * the database. Stripe's idempotency key is derived from our Payment id, so retries after a
 * timeout can never create a second charge.
 */
export async function ensurePaymentIntent(orderId: string): Promise<{ clientSecret: string; amountCents: number }> {
  const payment = await prisma.payment.findUnique({ where: { orderId }, include: { order: { select: { status: true, orderNumber: true, type: true } } } });
  if (!payment) throw new ApiError(404, "ORDER_NOT_FOUND");
  if (payment.order.status !== "PENDING_PAYMENT") throw new ApiError(409, "ORDER_NOT_PAYABLE");
  if (payment.status === "SUCCEEDED") throw new ApiError(409, "ALREADY_PAID");

  try {
    if (payment.stripePaymentIntentId) {
      const existing = await stripe().paymentIntents.retrieve(payment.stripePaymentIntentId);
      if (existing.status === "canceled" || existing.status === "succeeded") throw new ApiError(409, "ORDER_NOT_PAYABLE");
      if (!existing.client_secret) throw new ApiError(502, "PAYMENT_PROVIDER_UNAVAILABLE");
      return { clientSecret: existing.client_secret, amountCents: existing.amount };
    }
    const intent = await stripe().paymentIntents.create(
      {
        amount: payment.amountCents,
        currency: "eur",
        automatic_payment_methods: { enabled: true }, // cards, Apple Pay, Google Pay as enabled in the Dashboard
        description: `BUNA — commande n° ${payment.order.orderNumber}`,
        metadata: { orderId, paymentId: payment.id, orderType: payment.order.type },
      },
      { idempotencyKey: `buna-pi-${payment.id}` },
    );
    await prisma.payment.update({ where: { id: payment.id }, data: { stripePaymentIntentId: intent.id } });
    if (!intent.client_secret) throw new ApiError(502, "PAYMENT_PROVIDER_UNAVAILABLE");
    return { clientSecret: intent.client_secret, amountCents: intent.amount };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Stripe.errors.StripeError) {
      log.error("stripe_error", { type: error.type, code: error.code, orderId });
      throw new ApiError(503, "PAYMENT_PROVIDER_UNAVAILABLE");
    }
    throw error;
  }
}

// ───────────────────────────── Webhooks ─────────────────────────────

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

/**
 * Processes a signature-verified Stripe event exactly once.
 * The PaymentEvent insert (unique stripeEventId) and all resulting changes share one
 * transaction: a duplicate delivery hits the unique constraint and is acknowledged; a crash
 * rolls everything back so Stripe's retry processes the event again from scratch.
 */
export async function processStripeEvent(event: Stripe.Event): Promise<WebhookOutcome> {
  const notifications: KitchenEvent[] = [];
  try {
    const outcome = await prisma.$transaction(
      async (tx) => {
        await tx.paymentEvent.create({ data: { stripeEventId: event.id, type: event.type, summary: summarize(event) } });

        if (isIntentEvent(event.type)) {
          await applyIntent(tx, event.data.object as Stripe.PaymentIntent, event.type, event.id, notifications);
          return "processed" as const;
        }
        switch (event.type) {
          case "refund.created":
          case "refund.updated":
          case "refund.failed":
            await applyRefund(tx, event.data.object as Stripe.Refund);
            return "processed" as const;
          case "charge.dispute.created": {
            const dispute = event.data.object as Stripe.Dispute;
            const piId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
            if (piId) await flagByIntent(tx, piId, "Litige bancaire ouvert sur Stripe");
            return "processed" as const;
          }
          default:
            return "ignored" as const;
        }
      },
      { timeout: 15_000 },
    );
    for (const n of notifications) await publishKitchenEvent(n);
    return outcome;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && String(error.meta?.target ?? "").includes("stripeEventId")) {
      return "duplicate";
    }
    throw error;
  }
}

function summarize(event: Stripe.Event): Prisma.InputJsonObject {
  const obj = event.data.object as { id?: string; amount?: number; status?: string; currency?: string };
  // Minimal, non-sensitive summary; full payloads stay in Stripe.
  return { objectId: obj.id ?? null, amount: obj.amount ?? null, status: obj.status ?? null, currency: obj.currency ?? null, livemode: event.livemode };
}

async function lockPaymentByIntent(tx: Tx, intent: Stripe.PaymentIntent) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Payment" WHERE "stripePaymentIntentId" = ${intent.id} FOR UPDATE`;
  let id = rows[0]?.id;
  // The PaymentIntent was created but saving its id failed: link it through our metadata.
  if (!id && intent.metadata?.paymentId) {
    const byMeta = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Payment" WHERE "id" = ${intent.metadata.paymentId}::uuid AND "stripePaymentIntentId" IS NULL FOR UPDATE`;
    id = byMeta[0]?.id;
    if (id) await tx.payment.update({ where: { id }, data: { stripePaymentIntentId: intent.id } });
  }
  return id ? tx.payment.findUniqueOrThrow({ where: { id }, include: { order: { include: { items: true } } } }) : null;
}

async function applyIntent(tx: Tx, intent: Stripe.PaymentIntent, type: IntentEvent, eventId: string, notifications: KitchenEvent[]) {
  const payment = await lockPaymentByIntent(tx, intent);
  if (!payment) {
    log.warn("webhook_unknown_payment_intent", { intent: intent.id, eventId });
    return;
  }
  await tx.paymentEvent.update({ where: { stripeEventId: eventId }, data: { paymentId: payment.id } });

  const decision = decidePaymentUpdate({
    current: payment.status,
    event: type,
    expectedAmountCents: payment.amountCents,
    receivedAmountCents: intent.amount_received,
    currency: intent.currency,
  });

  if (decision.action === "reject") {
    log.error("payment_amount_mismatch", { paymentId: payment.id, reason: decision.reason, expected: payment.amountCents, received: intent.amount_received });
    await tx.order.update({ where: { id: payment.orderId }, data: { needsAttention: true, attentionReason: `Paiement incohérent (${decision.reason}) — vérifier sur Stripe` } });
    return;
  }
  if (decision.action === "ignore") return;

  await tx.payment.update({
    where: { id: payment.id },
    data: { status: decision.to, failureCode: decision.to === "FAILED" ? (intent.last_payment_error?.code ?? "failed") : null },
  });

  const order = payment.order;
  if (decision.to === "SUCCEEDED") {
    if (order.status === "CANCELLED") {
      // Customer paid an order that was cancelled meanwhile: never drop the money silently.
      await tx.order.update({ where: { id: order.id }, data: { needsAttention: true, attentionReason: "Payé après annulation — rembourser" } });
      return;
    }
    if (!canTransition(order.status, "PAID", "stripe")) return; // already PAID or further along
    const now = new Date();
    const settings = await tx.businessSettings.findUnique({ where: { id: 1 } });
    const ahead = await tx.order.count({ where: { status: { in: ["PAID", "ACCEPTED", "PREPARING"] } } });
    const collectionNumber = order.type === "TAKEAWAY" ? await nextDailyValue(tx, order.serviceDate, "collection") : null;
    const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);

    // Stock: decrement tracked products; a shortfall flags the order instead of failing the payment.
    let stockShort = false;
    for (const item of order.items) {
      if (!item.productId) continue;
      const rows = await tx.$queryRaw<{ quantity: number }[]>`
        UPDATE "Inventory" SET "quantity" = "quantity" - ${item.quantity}, "updatedAt" = now()
        WHERE "productId" = ${item.productId}::uuid AND "trackStock" = true
        RETURNING "quantity"`;
      if (rows[0] && rows[0].quantity < 0) stockShort = true;
      if (rows[0] && rows[0].quantity <= 0) await tx.product.update({ where: { id: item.productId }, data: { isAvailable: false } });
    }

    assertTransition(order.status, "PAID", "stripe");
    await tx.order.update({
      where: { id: order.id },
      data: {
        status: "PAID",
        paidAt: now,
        collectionNumber,
        estimatedReadyAt: estimateReadyAt({
          now,
          type: order.type,
          itemCount,
          activeOrdersAhead: ahead,
          settings: settings ?? { dineInPrepMinutes: 8, takeawayPrepMinutes: 8, perItemPrepMinutes: 2 },
        }),
        ...(order.status === "EXPIRED" ? { needsAttention: true, attentionReason: "Paiement reçu après expiration de la commande" } : {}),
        ...(stockShort ? { needsAttention: true, attentionReason: "Stock insuffisant pour un article" } : {}),
      },
    });
    await tx.orderStatusEvent.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: "PAID", actor: "stripe" } });

    if (order.type === "DINE_IN" && order.tableId) {
      await tx.coffeeTable.updateMany({ where: { id: order.tableId, occupancy: { not: "OCCUPIED" } }, data: { occupancy: "OCCUPIED", occupiedSince: now } });
    }
    notifications.push({ kind: "order.paid", orderId: order.id, status: "PAID" });
    return;
  }

  if (decision.to === "CANCELLED" && canTransition(order.status, "CANCELLED", "stripe")) {
    await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "payment_cancelled" } });
    await tx.orderStatusEvent.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: "CANCELLED", actor: "stripe", reason: intent.cancellation_reason ?? null } });
  }
  // FAILED / PROCESSING / REQUIRES_PAYMENT: the order stays PENDING_PAYMENT; the customer can retry.
}

async function applyRefund(tx: Tx, refund: Stripe.Refund) {
  const piId = typeof refund.payment_intent === "string" ? refund.payment_intent : refund.payment_intent?.id;
  if (!piId) return;
  const payment = await tx.payment.findUnique({ where: { stripePaymentIntentId: piId } });
  if (!payment) return;
  await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${payment.id}::uuid FOR UPDATE`;

  const status = mapStripeRefundStatus(refund.status);
  const local =
    (await tx.refund.findUnique({ where: { stripeRefundId: refund.id } })) ??
    (refund.metadata?.refundId ? await tx.refund.findUnique({ where: { id: refund.metadata.refundId } }) : null);

  if (local) {
    await tx.refund.update({ where: { id: local.id }, data: { stripeRefundId: refund.id, status } });
  } else {
    // Refund issued directly in the Stripe Dashboard: record it so reports stay correct.
    await tx.refund.create({
      data: { paymentId: payment.id, stripeRefundId: refund.id, idempotencyKey: `stripe:${refund.id}`, amountCents: refund.amount, reason: refund.reason ?? "stripe_dashboard", status, requestedByUserId: null },
    });
  }
  const succeeded = await tx.refund.aggregate({ where: { paymentId: payment.id, status: "SUCCEEDED" }, _sum: { amountCents: true } });
  await tx.payment.update({ where: { id: payment.id }, data: { refundedCents: Math.min(payment.amountCents, succeeded._sum.amountCents ?? 0) } });
}

async function flagByIntent(tx: Tx, piId: string, reason: string) {
  const payment = await tx.payment.findUnique({ where: { stripePaymentIntentId: piId }, select: { orderId: true } });
  if (payment) await tx.order.update({ where: { id: payment.orderId }, data: { needsAttention: true, attentionReason: reason } });
}

// ───────────────────────────── Refunds ─────────────────────────────

export async function createRefund(input: { paymentId: string; amountCents: number; reason: string }, staff: StaffContext, ipHash: string | null) {
  const refund = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${input.paymentId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findUnique({ where: { id: input.paymentId }, include: { refunds: true } });
    if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND");
    if (payment.status !== "SUCCEEDED" || !payment.stripePaymentIntentId) throw new ApiError(409, "PAYMENT_NOT_REFUNDABLE");
    const available = refundableCents(payment.amountCents, payment.refunds);
    if (input.amountCents > available) throw new ApiError(409, "REFUND_EXCEEDS_BALANCE", { availableCents: available });
    const created = await tx.refund.create({
      data: { paymentId: payment.id, idempotencyKey: crypto.randomUUID(), amountCents: input.amountCents, reason: input.reason, requestedByUserId: staff.userId },
    });
    await audit({ actorUserId: staff.userId, action: "refund.requested", entityType: "Payment", entityId: payment.id, metadata: { refundId: created.id, amountCents: input.amountCents, reason: input.reason }, ipHash }, tx);
    return { ...created, stripePaymentIntentId: payment.stripePaymentIntentId };
  });

  try {
    const stripeRefund = await stripe().refunds.create(
      { payment_intent: refund.stripePaymentIntentId, amount: refund.amountCents, metadata: { refundId: refund.id } },
      { idempotencyKey: `buna-refund-${refund.id}` },
    );
    await prisma.refund.update({ where: { id: refund.id }, data: { stripeRefundId: stripeRefund.id, status: mapStripeRefundStatus(stripeRefund.status) } });
    return { refundId: refund.id, status: mapStripeRefundStatus(stripeRefund.status) };
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError || error instanceof Stripe.errors.StripeCardError) {
      await prisma.refund.update({ where: { id: refund.id }, data: { status: "FAILED" } });
      throw new ApiError(422, "REFUND_REJECTED_BY_STRIPE", { message: error.message });
    }
    // Unknown outcome (timeout/outage): keep PENDING; retrying with the same idempotency key is safe.
    log.error("refund_unknown_outcome", { refundId: refund.id, error });
    throw new ApiError(502, "REFUND_PENDING_RETRY", { refundId: refund.id });
  }
}

/** Re-sends a PENDING refund whose outcome is unknown (same idempotency key → no double refund). */
export async function retryPendingRefund(refundId: string) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!refund || refund.status !== "PENDING" || !refund.payment.stripePaymentIntentId) throw new ApiError(409, "REFUND_NOT_RETRYABLE");
  const r = await stripe().refunds.create(
    { payment_intent: refund.payment.stripePaymentIntentId, amount: refund.amountCents, metadata: { refundId: refund.id } },
    { idempotencyKey: `buna-refund-${refund.id}` },
  );
  await prisma.refund.update({ where: { id: refund.id }, data: { stripeRefundId: r.id, status: mapStripeRefundStatus(r.status) } });
}

// ───────────────────────────── Reconciliation & expiry ─────────────────────────────

const INTENT_STATUS_EVENT: Partial<Record<Stripe.PaymentIntent.Status, IntentEvent>> = {
  succeeded: "payment_intent.succeeded",
  processing: "payment_intent.processing",
  canceled: "payment_intent.canceled",
  requires_payment_method: "payment_intent.payment_failed",
};

/**
 * Pulls the PaymentIntent from Stripe and applies its state through the same rules as the
 * webhook. Use when a webhook was missed (outage, misconfiguration). Idempotent.
 */
export async function reconcilePayment(paymentId: string): Promise<{ status: string }> {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment?.stripePaymentIntentId) throw new ApiError(404, "PAYMENT_NOT_FOUND");
  const intent = await stripe().paymentIntents.retrieve(payment.stripePaymentIntentId);
  const type = INTENT_STATUS_EVENT[intent.status];
  if (type) {
    const notifications: KitchenEvent[] = [];
    await prisma.$transaction(async (tx) => {
      const syntheticId = `reconcile:${intent.id}:${intent.status}:${Date.now()}`;
      await tx.paymentEvent.create({ data: { stripeEventId: syntheticId, type: `reconcile.${type}`, summary: { objectId: intent.id, status: intent.status } } });
      await applyIntent(tx, intent, type, syntheticId, notifications);
    });
    for (const n of notifications) await publishKitchenEvent(n);
  }
  const refunds = await stripe().refunds.list({ payment_intent: intent.id, limit: 100 });
  for (const r of refunds.data) await prisma.$transaction((tx) => applyRefund(tx, r));
  return { status: intent.status };
}

/** Cancels PaymentIntents of orders left unpaid past the TTL, then expires the orders. */
export async function expireStaleOrders(now = new Date()): Promise<{ expired: number; skipped: number }> {
  const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
  const cutoff = new Date(now.getTime() - (settings?.orderPaymentTtlMin ?? 30) * 60_000);
  const stale = await prisma.order.findMany({ where: { status: "PENDING_PAYMENT", createdAt: { lt: cutoff } }, include: { payment: true }, take: 100 });
  let expired = 0;
  let skipped = 0;
  for (const order of stale) {
    const pi = order.payment?.stripePaymentIntentId;
    if (pi) {
      try {
        const intent = await stripe().paymentIntents.retrieve(pi);
        if (intent.status === "succeeded" || intent.status === "processing") {
          skipped++; // the webhook (or reconciliation) will mark it paid
          continue;
        }
        if (intent.status !== "canceled") await stripe().paymentIntents.cancel(pi, { cancellation_reason: "abandoned" });
      } catch (error) {
        log.warn("expire_cancel_failed", { orderId: order.id, error });
        skipped++;
        continue;
      }
    }
    const res = await prisma.order.updateMany({ where: { id: order.id, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } });
    if (res.count === 1) {
      await prisma.orderStatusEvent.create({ data: { orderId: order.id, fromStatus: "PENDING_PAYMENT", toStatus: "EXPIRED", actor: "system" } });
      if (order.payment && order.payment.status !== "SUCCEEDED") await prisma.payment.update({ where: { id: order.payment.id }, data: { status: "CANCELLED" } });
      expired++;
    }
  }
  return { expired, skipped };
}
