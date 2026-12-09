import { z } from "zod";
import { requireStaffApi } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
import { audit } from "@/lib/audit";
import { route } from "@/lib/http";
import { ipHash } from "@/lib/security/request";
import { centsToDecimal, toCsv } from "@/features/analytics/csv";
import { lastDays, paymentsReport, popularProducts, revenueSeries } from "@/services/analytics-service";

export const dynamic = "force-dynamic";

const query = z.object({ report: z.enum(["orders", "revenue", "products", "payments"]), days: z.coerce.number().int().min(1).max(3660).default(30) });

/** GET /api/admin/reports/export?report=orders|revenue|products|payments&days=30 — CSV (formula-injection safe). */
export const GET = route("admin.reports.export", async (req: Request) => {
  const staff = await requireStaffApi("reports:view");
  const { report, days } = query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const range = lastDays(days);
  let csv: string;

  if (report === "revenue") {
    const rows = await revenueSeries(range, days <= 31 ? "day" : days <= 120 ? "week" : "month");
    csv = toCsv(["period", "orders", "revenue_eur"], rows.map((r) => [r.bucket, r.orders, centsToDecimal(r.grossCents)]));
  } else if (report === "products") {
    const rows = await popularProducts(range, 500);
    csv = toCsv(["product", "slug", "quantity", "revenue_eur"], rows.map((r) => [r.name, r.slug, r.quantity, centsToDecimal(r.revenueCents)]));
  } else if (report === "payments") {
    const rows = await paymentsReport(range);
    csv = toCsv(
      ["created_at_utc", "order_number", "service_date", "type", "amount_eur", "status", "refunded_eur", "stripe_payment_intent"],
      rows.map((p) => [p.createdAt, p.order.orderNumber, p.order.serviceDate.toISOString().slice(0, 10), p.order.type, centsToDecimal(p.amountCents), p.status, centsToDecimal(p.refundedCents), p.stripePaymentIntentId]),
    );
  } else {
    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: range.from, lt: range.to } },
      orderBy: { createdAt: "asc" },
      take: 50_000,
      include: { table: { select: { number: true } }, payment: { select: { status: true, refundedCents: true } } },
    });
    csv = toCsv(
      ["created_at_utc", "service_date", "order_number", "type", "table", "collection_number", "status", "total_eur", "vat_eur", "payment_status", "refunded_eur"],
      orders.map((o) => [o.createdAt, o.serviceDate.toISOString().slice(0, 10), o.orderNumber, o.type, o.table?.number, o.collectionNumber, o.status, centsToDecimal(o.totalCents), centsToDecimal(o.vatCents), o.payment?.status, centsToDecimal(o.payment?.refundedCents ?? 0)]),
    );
  }

  await audit({ actorUserId: staff.userId, action: "report.exported", entityType: "Report", entityId: report, metadata: { days }, ipHash: ipHash(req.headers) });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="buna-${report}-${days}j.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
