import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/database/prisma";
import { ApiError } from "@/lib/http";
import { getCustomerOrder, listKitchenOrders, reportUnavailableItem, transitionOrder } from "@/services/order-service";
import { processStripeEvent } from "@/services/payment-service";
import { intentEvent, resetDatabase, seedPendingOrder, seedStaff } from "../helpers/db";

async function paid(type: "DINE_IN" | "TAKEAWAY" = "TAKEAWAY") {
  const seeded = await seedPendingOrder({ type });
  await processStripeEvent(intentEvent("payment_intent.succeeded", { id: seeded.payment.stripePaymentIntentId!, amount: seeded.payment.amountCents }));
  return seeded;
}

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof ApiError ? e.code : (e as Error).name;
  }
};

describe("kitchen workflow and state transitions", () => {
  beforeEach(resetDatabase);

  it("only paid orders appear on the kitchen board", async () => {
    await seedPendingOrder();
    const { order } = await paid();
    const board = await listKitchenOrders();
    expect(board.map((o) => o.id)).toEqual([order.id]);
  });

  it("employee moves a paid order through the full workflow", async () => {
    const employee = await seedStaff("EMPLOYEE");
    const { order } = await paid();
    for (const to of ["ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const) await transitionOrder(order.id, to, employee);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { statusEvents: true } });
    expect(after.status).toBe("COMPLETED");
    expect(after.acceptedAt && after.preparingAt && after.readyAt && after.completedAt).toBeTruthy();
    expect(after.statusEvents.filter((e) => e.actor === employee.userId)).toHaveLength(4);
  });

  it("employees cannot accept unpaid orders, skip steps or cancel", async () => {
    const employee = await seedStaff("EMPLOYEE");
    const { order: unpaid } = await seedPendingOrder();
    expect(await code(transitionOrder(unpaid.id, "ACCEPTED", employee))).toBe("TransitionError");
    const { order } = await paid();
    expect(await code(transitionOrder(order.id, "READY", employee))).toBe("TransitionError");
    expect(await code(transitionOrder(order.id, "CANCELLED", employee))).toBe("TransitionError");
  });

  it("two tablets advancing the same order: exactly one succeeds", async () => {
    const a = await seedStaff("EMPLOYEE");
    const b = await seedStaff("EMPLOYEE");
    const { order } = await paid();
    const results = await Promise.allSettled([transitionOrder(order.id, "ACCEPTED", a), transitionOrder(order.id, "ACCEPTED", b)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.orderStatusEvent.count({ where: { orderId: order.id, toStatus: "ACCEPTED" } })).toBe(1);
  });

  it("managers can cancel a paid order; it is audited", async () => {
    const admin = await seedStaff("ADMIN");
    const { order } = await paid();
    await transitionOrder(order.id, "CANCELLED", admin, "Client parti");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("CANCELLED");
    expect(await prisma.auditLog.count({ where: { action: "order.cancelled", entityId: order.id } })).toBe(1);
  });

  it("reporting an unavailable item flags the order, stops selling the product and keeps prices intact", async () => {
    const employee = await seedStaff("EMPLOYEE");
    const { order, product } = await paid();
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    await reportUnavailableItem(item.id, employee, "Plus de lait d'avoine");
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
    expect(after.needsAttention).toBe(true);
    expect(after.items[0]?.unavailable).toBe(true);
    expect(after.items[0]?.unitPriceCents).toBe(525);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).isAvailable).toBe(false);
  });

  it("historical orders keep their price when the menu price changes", async () => {
    const { order, product } = await paid();
    await prisma.product.update({ where: { id: product.id }, data: { basePriceCents: 990, nameFr: "Latte (nouveau)" } });
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    expect(item.unitPriceCents).toBe(525);
    expect(item.productNameFr).toBe("Latte");
  });

  it("the database refuses to rewrite a paid order's line price", async () => {
    const { order } = await paid();
    await expect(prisma.orderItem.updateMany({ where: { orderId: order.id }, data: { unitPriceCents: 1, lineTotalCents: 2 } })).rejects.toThrow();
  });
});

describe("customer order access (IDOR)", () => {
  beforeEach(resetDatabase);

  it("returns the order only with the right access token", async () => {
    const { order } = await seedPendingOrder();
    expect((await getCustomerOrder(order.id, "customer-token")).id).toBe(order.id);
    expect(await code(getCustomerOrder(order.id, "wrong-token"))).toBe("ORDER_NOT_FOUND");
    expect(await code(getCustomerOrder(order.id, null))).toBe("ORDER_NOT_FOUND");
  });

  it("gives the same answer for unknown ids and wrong tokens (no enumeration oracle)", async () => {
    expect(await code(getCustomerOrder("00000000-0000-4000-8000-000000000000", "customer-token"))).toBe("ORDER_NOT_FOUND");
  });

  it("does not expose internal fields", async () => {
    const { order } = await seedPendingOrder();
    const view = await getCustomerOrder(order.id, "customer-token");
    expect(view).not.toHaveProperty("accessTokenHash");
    expect(view).not.toHaveProperty("idempotencyKey");
    expect(view).not.toHaveProperty("networkSessionId");
  });
});

describe("audit log immutability", () => {
  beforeEach(resetDatabase);
  it("cannot be edited or deleted", async () => {
    const log = await prisma.auditLog.create({ data: { action: "test", entityType: "Test" } });
    await expect(prisma.auditLog.update({ where: { id: log.id }, data: { action: "tampered" } })).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow();
  });
});

vi.setConfig({ testTimeout: 30_000 });
