import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";

/**
 * Business analytics. Revenue = paid orders (status reached PAID or later, cancelled orders
 * included because they were charged) minus succeeded refunds. Buckets use Europe/Paris time.
 * No personal data is involved: aggregates only.
 */

const PAID_STATUSES = Prisma.sql`('PAID','ACCEPTED','PREPARING','READY','COMPLETED','CANCELLED')`;

export type Range = { from: Date; to: Date };

export async function summary(range: Range) {
  const [row] = await prisma.$queryRaw<
    { orders: bigint; gross: bigint | null; dine_in: bigint | null; takeaway: bigint | null; refunds: bigint | null }[]
  >`
    SELECT count(*)                                                              AS orders,
           sum(o."totalCents")                                                   AS gross,
           sum(o."totalCents") FILTER (WHERE o."type" = 'DINE_IN')               AS dine_in,
           sum(o."totalCents") FILTER (WHERE o."type" = 'TAKEAWAY')              AS takeaway,
           (SELECT sum(r."amountCents") FROM "Refund" r
             WHERE r."status" = 'SUCCEEDED' AND r."createdAt" >= ${range.from} AND r."createdAt" < ${range.to}) AS refunds
    FROM "Order" o
    WHERE o."paidAt" >= ${range.from} AND o."paidAt" < ${range.to} AND o."status" IN ${PAID_STATUSES}`;
  const orders = Number(row?.orders ?? 0);
  const gross = Number(row?.gross ?? 0);
  const refunds = Number(row?.refunds ?? 0);
  return {
    orders,
    grossCents: gross,
    refundsCents: refunds,
    netCents: gross - refunds,
    averageOrderCents: orders ? Math.round(gross / orders) : 0,
    dineInCents: Number(row?.dine_in ?? 0),
    takeawayCents: Number(row?.takeaway ?? 0),
  };
}

export async function revenueSeries(range: Range, bucket: "day" | "week" | "month") {
  const unit = Prisma.raw(`'${bucket}'`); // whitelisted literal, never user input
  const rows = await prisma.$queryRaw<{ bucket: Date; orders: bigint; gross: bigint }[]>`
    SELECT date_trunc(${unit}, o."paidAt" AT TIME ZONE 'Europe/Paris') AS bucket,
           count(*) AS orders,
           sum(o."totalCents") AS gross
    FROM "Order" o
    WHERE o."paidAt" >= ${range.from} AND o."paidAt" < ${range.to} AND o."status" IN ${PAID_STATUSES}
    GROUP BY 1 ORDER BY 1`;
  return rows.map((r) => ({ bucket: r.bucket.toISOString().slice(0, 10), orders: Number(r.orders), grossCents: Number(r.gross) }));
}

export async function popularProducts(range: Range, limit = 10) {
  const rows = await prisma.$queryRaw<{ slug: string; name: string; quantity: bigint; revenue: bigint }[]>`
    SELECT i."productSlug" AS slug, max(i."productNameFr") AS name, sum(i."quantity") AS quantity, sum(i."lineTotalCents") AS revenue
    FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
    WHERE o."paidAt" >= ${range.from} AND o."paidAt" < ${range.to} AND o."status" IN ${PAID_STATUSES}
    GROUP BY i."productSlug" ORDER BY quantity DESC, revenue DESC LIMIT ${limit}`;
  return rows.map((r) => ({ slug: r.slug, name: r.name, quantity: Number(r.quantity), revenueCents: Number(r.revenue) }));
}

export async function peakHours(range: Range) {
  const rows = await prisma.$queryRaw<{ hour: number; orders: bigint }[]>`
    SELECT extract(hour FROM o."paidAt" AT TIME ZONE 'Europe/Paris')::int AS hour, count(*) AS orders
    FROM "Order" o
    WHERE o."paidAt" >= ${range.from} AND o."paidAt" < ${range.to} AND o."status" IN ${PAID_STATUSES}
    GROUP BY 1 ORDER BY 1`;
  const byHour = new Map(rows.map((r) => [r.hour, Number(r.orders)]));
  return Array.from({ length: 15 }, (_, i) => i + 7).map((h) => ({ hour: h, orders: byHour.get(h) ?? 0 }));
}

export async function paymentsReport(range: Range) {
  return prisma.payment.findMany({
    where: { createdAt: { gte: range.from, lt: range.to } },
    orderBy: { createdAt: "desc" },
    take: 500,
    include: { order: { select: { orderNumber: true, type: true, status: true, serviceDate: true } }, refunds: true },
  });
}

export function lastDays(days: number, now = new Date()): Range {
  return { from: new Date(now.getTime() - days * 86_400_000), to: new Date(now.getTime() + 60_000) };
}
