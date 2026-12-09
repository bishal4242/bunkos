import { notFound } from "next/navigation";
import { prisma } from "@/lib/database/prisma";
import { requireStaffPage } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { uuidSchema } from "@/lib/validation/schemas";
import { formatEur } from "@/lib/money";
import { formatParisDateTime } from "@/lib/time";
import { computeTotals, formatRate } from "@/features/orders/tax";
import { formatCollectionNumber } from "@/features/orders/estimate";
import { refundableCents } from "@/features/payments/payment-state";
import { Badge, Card } from "@/components/ui/primitives";
import { PageHeader } from "@/components/admin/action-button";
import { OrderAdminActions } from "@/components/admin/order-admin-actions";

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage("payments:view");
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: { include: { options: true } }, table: true, payment: { include: { refunds: { orderBy: { createdAt: "asc" } }, events: { orderBy: { receivedAt: "asc" } } } }, statusEvents: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();
  const vat = computeTotals(order.items.map((i) => ({ lineTotalCents: i.lineTotalCents, vatRateBps: i.vatRateBps })));
  const refundable = order.payment ? refundableCents(order.payment.amountCents, order.payment.refunds) : 0;

  return (
    <div className="space-y-6">
      <PageHeader title={`Commande n° ${order.orderNumber}`} description={`${formatParisDateTime(order.createdAt)} · ${order.type === "DINE_IN" ? `Table ${order.table?.number}` : `À emporter ${order.collectionNumber ? formatCollectionNumber(order.collectionNumber) : ""}`}`}>
        <Badge tone="espresso">{order.status}</Badge>
      </PageHeader>
      {order.needsAttention ? <Card className="p-4 text-sm text-ember-500 ring-ember-500/30">{order.attentionReason}</Card> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="divide-y divide-espresso-900/[0.06] text-sm">
          {order.items.map((i) => (
            <div key={i.id} className="flex justify-between gap-4 p-4">
              <div>
                <p className={i.unavailable ? "font-medium line-through" : "font-medium"}>
                  {i.quantity} × {i.productNameFr} {i.variantNameFr ? `· ${i.variantNameFr}` : ""}
                </p>
                <p className="text-xs text-charcoal-500">
                  {i.options.map((o) => `${o.valueNameFr}${o.priceDeltaCents ? ` (+${formatEur(o.priceDeltaCents)})` : ""}`).join(" · ")} · {formatEur(i.unitPriceCents)} / u · TVA {formatRate(i.vatRateBps)}
                </p>
              </div>
              <span className="tabular">{formatEur(i.lineTotalCents)}</span>
            </div>
          ))}
          {vat.buckets.map((b) => (
            <div key={b.rateBps} className="flex justify-between px-4 py-2 text-xs text-charcoal-500">
              <span>
                TVA {formatRate(b.rateBps)} sur {formatEur(b.netCents)} HT
              </span>
              <span className="tabular">{formatEur(b.vatCents)}</span>
            </div>
          ))}
          <div className="flex justify-between p-4 font-semibold">
            <span>Total TTC</span>
            <span className="tabular">{formatEur(order.totalCents)}</span>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold">Paiement</h2>
            <p>
              Statut : <Badge tone={order.payment?.status === "SUCCEEDED" ? "matcha" : "amber"}>{order.payment?.status ?? "—"}</Badge>
            </p>
            {order.payment?.stripePaymentIntentId ? <p className="break-all text-xs text-charcoal-500">Stripe : {order.payment.stripePaymentIntentId}</p> : null}
            <p>Remboursé : {formatEur(order.payment?.refundedCents ?? 0)}</p>
            {order.payment?.refunds.map((r) => (
              <p key={r.id} className="text-xs text-charcoal-500">
                {formatParisDateTime(r.createdAt)} · {formatEur(r.amountCents)} · {r.status} · {r.reason}
              </p>
            ))}
          </Card>
          <OrderAdminActions
            orderId={order.id}
            paymentId={order.payment?.id ?? null}
            refundableCents={order.payment?.status === "SUCCEEDED" ? refundable : 0}
            canCancel={hasPermission(staff.role, "orders:cancel") && !["COMPLETED", "CANCELLED", "EXPIRED", "PENDING_PAYMENT"].includes(order.status)}
            canRefund={hasPermission(staff.role, "refunds:create")}
            pendingRefundIds={order.payment?.refunds.filter((r) => r.status === "PENDING").map((r) => r.id) ?? []}
          />
          <Card className="p-5 text-sm">
            <h2 className="mb-2 font-semibold">Historique</h2>
            <ol className="space-y-1 text-xs">
              {order.statusEvents.map((e) => (
                <li key={e.id}>
                  {formatParisDateTime(e.createdAt)} — {e.fromStatus ?? "∅"} → {e.toStatus} <span className="text-charcoal-500">({e.actor.length > 12 ? "équipe" : e.actor})</span>
                </li>
              ))}
              {order.payment?.events.map((e) => (
                <li key={e.id} className="text-charcoal-500">
                  {formatParisDateTime(e.receivedAt)} — Stripe {e.type}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
