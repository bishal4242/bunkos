import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/http";
import { log } from "@/lib/logger";
import { audit } from "@/lib/audit";
import { constantTimeEqual, hmacSha256, sha256Hex } from "@/lib/security/crypto";
import { publishKitchenEvent } from "@/lib/realtime/publish";
import { parisServiceDate } from "@/lib/time";
import { priceCart } from "@/features/menu/pricing";
import { computeTotals } from "@/features/orders/tax";
import { assertTransition, type OrderStatus, STATUS_TIMESTAMP, type TransitionActor } from "@/features/orders/state-machine";
import type { CreateOrderInput } from "@/lib/validation/schemas";
import type { StaffContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { loadProductsForPricing } from "./menu-service";
import { getServiceState } from "./settings-service";
import { checkOrderingNetwork } from "./network-service";
import { resolveTableSession } from "./table-service";
import { nextDailyValue } from "./counters";
import { ensurePaymentIntent } from "./payment-service";

/**
 * The customer's proof of ownership of an order (no accounts). Derived from the
 * client-generated idempotency key with a server secret, so a retried request returns the
 * same token; only its SHA-256 hash is stored. Without it, order ids are useless (IDOR).
 */
export function orderAccessToken(idempotencyKey: string): string {
  return hmacSha256(env().PSEUDONYM_SECRET, `order-access:v1:${idempotencyKey}`).toString("base64url");
}

export type CreatedOrder = {
  orderId: string;
  orderNumber: number;
  accessToken: string;
  totalCents: number;
  clientSecret: string | null;
  paymentUnavailable: boolean;
  duplicate: boolean;
};

export async function createOrder(input: CreateOrderInput, idempotencyKey: string, now = new Date()): Promise<CreatedOrder> {
  const accessToken = orderAccessToken(idempotencyKey);

  // 1. Duplicate submission (double tap, network retry) → same order, same PaymentIntent.
  const existing = await prisma.order.findUnique({ where: { idempotencyKey }, select: { id: true, orderNumber: true, totalCents: true, status: true } });
  if (existing) return finishWithPayment(existing.id, existing.orderNumber, existing.totalCents, accessToken, true);

  // 2. Business state.
  const { settings, shopOpen, kitchenOpen } = await getServiceState(now);
  if (!settings.acceptOrders || !shopOpen) throw new ApiError(409, "ORDERING_CLOSED");
  if (input.type === "TAKEAWAY" && !settings.acceptTakeaway) throw new ApiError(409, "TAKEAWAY_DISABLED");
  if (input.type === "DINE_IN" && !settings.acceptDineIn) throw new ApiError(409, "DINE_IN_DISABLED");

  // 3. Guest Wi-Fi (fails closed when required and no router adapter is configured).
  const network = await checkOrderingNetwork(settings.requireNetworkAuth, now);
  if (!network.allowed) throw new ApiError(403, network.code);

  // 4. Table comes only from the verified, server-side table session.
  const table = input.type === "DINE_IN" ? await resolveTableSession(now) : null;
  if (input.type === "DINE_IN" && !table) throw new ApiError(403, "TABLE_SESSION_REQUIRED");

  // 5. Authoritative pricing from the database.
  const products = await loadProductsForPricing(input.lines.map((l) => l.productSlug));
  const lines = priceCart(products, input.lines);
  if (!kitchenOpen && lines.some((l) => l.requiresKitchen)) throw new ApiError(409, "KITCHEN_CLOSED");
  const totals = computeTotals(lines);
  if (totals.totalCents < 50) throw new ApiError(409, "AMOUNT_TOO_SMALL"); // Stripe minimum for EUR

  // 6. Pending order + payment record, atomically.
  const serviceDate = parisServiceDate(now);
  let order: { id: string; orderNumber: number; totalCents: number };
  try {
    order = await prisma.$transaction(async (tx) => {
      const orderNumber = await nextDailyValue(tx, serviceDate, "order");
      const created = await tx.order.create({
        data: {
          orderNumber,
          type: input.type,
          serviceDate,
          tableId: table?.tableId ?? null,
          tableSessionId: table?.tableSessionId ?? null,
          networkSessionId: network.allowed ? network.networkSessionId : null,
          accessTokenHash: sha256Hex(accessToken),
          idempotencyKey,
          locale: input.locale,
          customerNote: input.customerNote || null,
          subtotalCents: totals.subtotalCents,
          vatCents: totals.vatCents,
          totalCents: totals.totalCents,
          items: {
            create: lines.map((l) => {
              const product = products.get(l.productSlug)!;
              return {
                productId: l.productId,
                productSlug: l.productSlug,
                productNameFr: l.productNameFr,
                productNameEn: l.productNameEn,
                variantKey: l.variantKey,
                variantNameFr: l.variantNameFr,
                variantNameEn: l.variantNameEn,
                unitPriceCents: l.unitPriceCents,
                quantity: l.quantity,
                lineTotalCents: l.lineTotalCents,
                vatRateBps: l.vatRateBps,
                allergenSnapshot: product.allergens.map((a) => ({ code: a.code, presence: a.presence })),
                allergensVerified: product.allergensVerified,
                options: { create: l.options },
              };
            }),
          },
          payment: { create: { amountCents: totals.totalCents } },
          statusEvents: { create: { fromStatus: null, toStatus: "PENDING_PAYMENT", actor: "customer" } },
        },
        select: { id: true, orderNumber: true, totalCents: true },
      });
      return created;
    });
  } catch (error) {
    // Two identical requests raced past step 1: return the winner.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await prisma.order.findUnique({ where: { idempotencyKey }, select: { id: true, orderNumber: true, totalCents: true } });
      if (winner) return finishWithPayment(winner.id, winner.orderNumber, winner.totalCents, accessToken, true);
    }
    throw error;
  }

  log.info("order_created", { orderId: order.id, type: input.type, totalCents: order.totalCents, lines: lines.length });
  return finishWithPayment(order.id, order.orderNumber, order.totalCents, accessToken, false);
}

async function finishWithPayment(orderId: string, orderNumber: number, totalCents: number, accessToken: string, duplicate: boolean): Promise<CreatedOrder> {
  try {
    const intent = await ensurePaymentIntent(orderId);
    return { orderId, orderNumber, accessToken, totalCents, clientSecret: intent.clientSecret, paymentUnavailable: false, duplicate };
  } catch (error) {
    if (error instanceof ApiError && error.code !== "PAYMENT_PROVIDER_UNAVAILABLE") throw error;
    // Stripe outage: the order is kept as PENDING_PAYMENT; the client retries via /api/payments.
    log.error("payment_intent_unavailable", { orderId, error });
    return { orderId, orderNumber, accessToken, totalCents, clientSecret: null, paymentUnavailable: true, duplicate };
  }
}

/** Verifies the customer's access token for an order (constant-time). */
export async function authorizeCustomerOrder(orderId: string, accessToken: string | null): Promise<void> {
  if (!accessToken || accessToken.length > 64) throw new ApiError(404, "ORDER_NOT_FOUND");
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { accessTokenHash: true } });
  // Same response whether the order does not exist or the token is wrong: no enumeration oracle.
  if (!order || !constantTimeEqual(order.accessTokenHash, sha256Hex(accessToken))) throw new ApiError(404, "ORDER_NOT_FOUND");
}

export async function getCustomerOrder(orderId: string, accessToken: string | null) {
  await authorizeCustomerOrder(orderId, accessToken);
  const o = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { include: { options: true } }, table: { select: { number: true } }, payment: { select: { status: true, refundedCents: true } } },
  });
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    type: o.type,
    status: o.status,
    tableNumber: o.table?.number ?? null,
    collectionNumber: o.collectionNumber,
    totalCents: o.totalCents,
    vatCents: o.vatCents,
    paymentStatus: o.payment?.status ?? null,
    refundedCents: o.payment?.refundedCents ?? 0,
    estimatedReadyAt: o.estimatedReadyAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    readyAt: o.readyAt?.toISOString() ?? null,
    items: o.items.map((i) => ({
      id: i.id,
      nameFr: i.productNameFr,
      nameEn: i.productNameEn,
      variantFr: i.variantNameFr,
      variantEn: i.variantNameEn,
      quantity: i.quantity,
      lineTotalCents: i.lineTotalCents,
      unavailable: i.unavailable,
      options: i.options.map((op) => ({ fr: op.valueNameFr, en: op.valueNameEn, priceDeltaCents: op.priceDeltaCents })),
    })),
  };
}
export type CustomerOrderView = Awaited<ReturnType<typeof getCustomerOrder>>;

// ───────────────────────────── Staff operations ─────────────────────────────

function actorFor(staff: StaffContext): TransitionActor {
  return staff.role === "EMPLOYEE" ? "staff" : "manager";
}

/**
 * Applies a status change with optimistic concurrency: the update only succeeds if the order
 * is still in the status we validated, so two tablets cannot double-advance an order.
 */
export async function transitionOrder(orderId: string, to: OrderStatus, staff: StaffContext, reason?: string) {
  const actor = actorFor(staff);
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { status: true, type: true, tableId: true } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND");
    assertTransition(order.status, to, actor);
    const column = STATUS_TIMESTAMP[to];
    const stamps: Prisma.OrderUpdateManyMutationInput = {};
    if (column) stamps[column] = now;
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: { ...stamps, status: to, ...(to === "CANCELLED" ? { cancelReason: reason ?? null } : {}) },
    });
    if (updated.count !== 1) throw new ApiError(409, "ORDER_CHANGED_CONCURRENTLY");
    await tx.orderStatusEvent.create({ data: { orderId, fromStatus: order.status, toStatus: to, actor: staff.userId, reason: reason ?? null } });
    if (to === "CANCELLED") {
      await audit({ actorUserId: staff.userId, action: "order.cancelled", entityType: "Order", entityId: orderId, metadata: { from: order.status, reason: reason ?? null } }, tx);
    }
    return { from: order.status };
  });
  await publishKitchenEvent({ kind: "order.updated", orderId, status: to });
  return result;
}

export async function reportUnavailableItem(orderItemId: string, staff: StaffContext, note?: string) {
  if (!hasPermission(staff.role, "orders:report_unavailable")) throw new ApiError(403, "FORBIDDEN");
  const item = await prisma.$transaction(async (tx) => {
    const item = await tx.orderItem.update({ where: { id: orderItemId }, data: { unavailable: true }, select: { orderId: true, productId: true, productNameFr: true } });
    await tx.order.update({ where: { id: item.orderId }, data: { needsAttention: true, attentionReason: `Produit indisponible : ${item.productNameFr}${note ? ` — ${note}` : ""}` } });
    // Stop selling it until someone switches it back on.
    if (item.productId) await tx.product.update({ where: { id: item.productId }, data: { isAvailable: false } });
    await audit({ actorUserId: staff.userId, action: "order.item_unavailable", entityType: "OrderItem", entityId: orderItemId, metadata: { productId: item.productId, note: note ?? null } }, tx);
    return item;
  });
  await publishKitchenEvent({ kind: "order.updated", orderId: item.orderId, status: "ATTENTION" });
  return item;
}

export async function listKitchenOrders(now = new Date()) {
  const since = new Date(now.getTime() - 3 * 3_600_000);
  const orders = await prisma.order.findMany({
    where: {
      OR: [{ status: { in: ["PAID", "ACCEPTED", "PREPARING", "READY"] } }, { status: "COMPLETED", completedAt: { gte: since } }],
    },
    orderBy: { paidAt: "asc" },
    take: 200,
    include: { items: { include: { options: true } }, table: { select: { number: true } }, payment: { select: { status: true } } },
  });
  return orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    type: o.type,
    status: o.status,
    tableNumber: o.table?.number ?? null,
    collectionNumber: o.collectionNumber,
    paymentStatus: o.payment?.status ?? null,
    customerNote: o.customerNote,
    needsAttention: o.needsAttention,
    attentionReason: o.attentionReason,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    acceptedAt: o.acceptedAt?.toISOString() ?? null,
    preparingAt: o.preparingAt?.toISOString() ?? null,
    readyAt: o.readyAt?.toISOString() ?? null,
    completedAt: o.completedAt?.toISOString() ?? null,
    estimatedReadyAt: o.estimatedReadyAt?.toISOString() ?? null,
    items: o.items.map((i) => ({
      id: i.id,
      name: i.productNameFr,
      variant: i.variantNameFr,
      quantity: i.quantity,
      unavailable: i.unavailable,
      allergensVerified: i.allergensVerified,
      allergens: (i.allergenSnapshot as { code: string; presence: string }[] | null) ?? [],
      options: i.options.map((op) => op.valueNameFr),
    })),
  }));
}
export type KitchenOrder = Awaited<ReturnType<typeof listKitchenOrders>>[number];
