import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { prisma } from "@/lib/database/prisma";
import { sha256Hex } from "@/lib/security/crypto";
import { parisServiceDate } from "@/lib/time";
import type { StaffContext } from "@/lib/auth/session";

export async function resetDatabase() {
  // AuditLog is append-only by trigger; TRUNCATE bypasses row triggers, which is what a test reset needs.
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE
    "PaymentEvent","Refund","Payment","OrderStatusEvent","OrderItemOption","OrderItem","Order","DailyCounter",
    "TableSession","QRToken","CoffeeTable","NetworkSession","RateLimitBucket","AuditLog",
    "ProductAllergen","ProductOptionValue","ProductOption","ProductVariant","ProductImage","Inventory","Product","Category",
    "Employee","User","Role","BusinessSettings","OpeningHours","PrivacyRequest" CASCADE`);
  await prisma.businessSettings.create({ data: { id: 1 } });
}

export async function seedStaff(role: "OWNER" | "ADMIN" | "EMPLOYEE"): Promise<StaffContext> {
  const r = await prisma.role.upsert({ where: { key: role }, update: {}, create: { key: role, label: role, description: role } });
  const user = await prisma.user.create({
    data: { authUserId: randomUUID(), email: `${role.toLowerCase()}-${randomUUID()}@test.local`, displayName: role, employee: { create: { roleId: r.id } } },
  });
  return { userId: user.id, authUserId: user.authUserId, email: user.email, displayName: role, role, mfaSatisfied: true };
}

/** Inserts a PENDING_PAYMENT order with a Payment linked to a (fake-id) PaymentIntent. */
export async function seedPendingOrder(opts: { type?: "DINE_IN" | "TAKEAWAY"; totalCents?: number; piId?: string; tableNumber?: number; trackStockQty?: number } = {}) {
  const type = opts.type ?? "TAKEAWAY";
  const total = opts.totalCents ?? 1050;
  const category = await prisma.category.upsert({ where: { slug: "test" }, update: {}, create: { slug: "test", nameFr: "Test", nameEn: "Test", status: "PUBLISHED" } });
  const product = await prisma.product.upsert({
    where: { slug: "latte-test" },
    update: {},
    create: { slug: "latte-test", categoryId: category.id, nameFr: "Latte", nameEn: "Latte", basePriceCents: 525, vatRateBps: 1000, status: "PUBLISHED", inventory: { create: { trackStock: opts.trackStockQty !== undefined, quantity: opts.trackStockQty ?? 0 } } },
  });
  const table =
    type === "DINE_IN"
      ? await prisma.coffeeTable.upsert({ where: { number: opts.tableNumber ?? 1 }, update: {}, create: { number: opts.tableNumber ?? 1 } })
      : null;
  const serviceDate = parisServiceDate();
  const count = await prisma.order.count({ where: { serviceDate } });
  const quantity = Math.max(1, Math.round(total / 525));
  const line = 525 * quantity;
  const order = await prisma.order.create({
    data: {
      orderNumber: count + 1,
      type,
      serviceDate,
      tableId: table?.id ?? null,
      accessTokenHash: sha256Hex("customer-token"),
      idempotencyKey: randomUUID(),
      subtotalCents: line,
      vatCents: Math.round(line / 11),
      totalCents: line,
      items: {
        create: {
          productId: product.id,
          productSlug: product.slug,
          productNameFr: "Latte",
          productNameEn: "Latte",
          unitPriceCents: 525,
          quantity,
          lineTotalCents: line,
          vatRateBps: 1000,
          allergenSnapshot: [],
          allergensVerified: false,
        },
      },
      payment: { create: { amountCents: line, stripePaymentIntentId: opts.piId ?? `pi_test_${randomUUID().replace(/-/g, "").slice(0, 20)}` } },
    },
    include: { payment: true },
  });
  return { order, payment: order.payment!, product, table };
}

export function intentEvent(type: string, pi: { id: string; amount: number; amount_received?: number; currency?: string; metadata?: Record<string, string> }, eventId = `evt_${randomUUID().replace(/-/g, "")}`) {
  return {
    id: eventId,
    object: "event",
    type,
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        object: "payment_intent",
        id: pi.id,
        amount: pi.amount,
        amount_received: pi.amount_received ?? (type === "payment_intent.succeeded" ? pi.amount : 0),
        currency: pi.currency ?? "eur",
        status: type.replace("payment_intent.", ""),
        metadata: pi.metadata ?? {},
        last_payment_error: type === "payment_intent.payment_failed" ? { code: "card_declined" } : null,
        cancellation_reason: null,
      },
    },
  } as unknown as Stripe.Event;
}
