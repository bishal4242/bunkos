import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

/**
 * Full order creation against a real database AND Stripe test mode.
 * Requires STRIPE_TEST_SECRET_KEY=sk_test_… (skipped otherwise — never with a live key).
 */
const stripeKey = process.env.STRIPE_TEST_SECRET_KEY;
const enabled = Boolean(stripeKey?.startsWith("sk_test_"));

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (n: string, v: string) => void jar.set(n, v),
    delete: (n: string) => void jar.delete(n),
  }),
  headers: async () => new Headers(),
}));

const { prisma } = await import("@/lib/database/prisma");
const { createOrder, getCustomerOrder } = await import("@/services/order-service");
const { authorizeNetworkSession } = await import("@/services/network-service");
const { resetDatabase } = await import("../helpers/db");
const { ApiError } = await import("@/lib/http");

async function seedMenuAndHours() {
  const cat = await prisma.category.create({ data: { slug: "classiques", nameFr: "Classiques", nameEn: "Classics", status: "PUBLISHED" } });
  await prisma.product.create({
    data: {
      slug: "latte",
      categoryId: cat.id,
      nameFr: "Latte",
      nameEn: "Latte",
      basePriceCents: 500,
      vatRateBps: 1000,
      status: "PUBLISHED",
      inventory: { create: {} },
      options: { create: [{ key: "syrup", nameFr: "Sirop", nameEn: "Syrup", values: { create: [{ key: "syrup", nameFr: "Sirop", nameEn: "Syrup", priceDeltaCents: 25 }] } }] },
    },
  });
  await prisma.product.create({ data: { slug: "draft-item", categoryId: cat.id, nameFr: "Brouillon", nameEn: "Draft", basePriceCents: 100, vatRateBps: 1000, status: "PENDING_APPROVAL" } });
  for (const scope of ["SHOP", "KITCHEN"] as const) for (let d = 1; d <= 7; d++) await prisma.openingHours.create({ data: { scope, weekday: d, opensAt: "00:00", closesAt: "23:59" } });
}

describe.skipIf(!enabled)("order creation with Stripe test mode", () => {
  beforeEach(async () => {
    jar.clear();
    await resetDatabase();
    await seedMenuAndHours();
    await authorizeNetworkSession({ query: new URLSearchParams(), headers: new Headers(), now: new Date() }); // development provider (test env)
  });

  it("prices on the server, creates a PENDING_PAYMENT order and a matching PaymentIntent", async () => {
    const created = await createOrder({ type: "TAKEAWAY", locale: "fr", lines: [{ productSlug: "latte", options: { syrup: ["syrup"] }, quantity: 2 }] }, randomUUID());
    expect(created.totalCents).toBe(1050);
    expect(created.clientSecret).toMatch(/^pi_.+_secret_/);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: created.orderId }, include: { payment: true, items: { include: { options: true } } } });
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.payment?.amountCents).toBe(1050);
    expect(order.items[0]?.options[0]?.priceDeltaCents).toBe(25);
  });

  it("is idempotent: the same Idempotency-Key never creates a second order or PaymentIntent", async () => {
    const key = randomUUID();
    const input = { type: "TAKEAWAY" as const, locale: "fr" as const, lines: [{ productSlug: "latte", options: {}, quantity: 1 }] };
    const [a, b] = await Promise.all([createOrder(input, key), createOrder(input, key)]);
    expect(a.orderId).toBe(b.orderId);
    expect(a.accessToken).toBe(b.accessToken);
    expect(await prisma.order.count()).toBe(1);
    const payment = await prisma.payment.findFirstOrThrow();
    expect(payment.stripePaymentIntentId).toMatch(/^pi_/);
  });

  it("refuses unpublished products and requires a verified table for dine-in", async () => {
    await expect(createOrder({ type: "TAKEAWAY", locale: "fr", lines: [{ productSlug: "draft-item", options: {}, quantity: 1 }] }, randomUUID())).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
    await expect(createOrder({ type: "DINE_IN", locale: "fr", lines: [{ productSlug: "latte", options: {}, quantity: 1 }] }, randomUUID())).rejects.toBeInstanceOf(ApiError);
  });

  it("fails closed without a guest Wi-Fi session", async () => {
    jar.clear();
    await expect(createOrder({ type: "TAKEAWAY", locale: "fr", lines: [{ productSlug: "latte", options: {}, quantity: 1 }] }, randomUUID())).rejects.toMatchObject({ code: "NETWORK_AUTH_REQUIRED" });
  });

  it("the returned access token unlocks the order; nothing else does", async () => {
    const created = await createOrder({ type: "TAKEAWAY", locale: "fr", lines: [{ productSlug: "latte", options: {}, quantity: 1 }] }, randomUUID());
    expect((await getCustomerOrder(created.orderId, created.accessToken)).status).toBe("PENDING_PAYMENT");
    await expect(getCustomerOrder(created.orderId, "x".repeat(43))).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
  });
});
