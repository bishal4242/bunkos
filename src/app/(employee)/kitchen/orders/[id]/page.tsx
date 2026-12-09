import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireStaffPage } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
import { uuidSchema } from "@/lib/validation/schemas";
import { formatEur } from "@/lib/money";
import { formatParisDateTime } from "@/lib/time";
import { formatCollectionNumber } from "@/features/orders/estimate";
import { Badge, Card } from "@/components/ui/primitives";

/** Order detail for staff: items, options, allergens, full status history. No price editing. */
export default async function KitchenOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("kitchen:view");
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: { include: { options: true } }, table: true, statusEvents: { orderBy: { createdAt: "asc" } }, payment: { select: { status: true } } },
  });
  if (!order) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6">
      <Link href="/kitchen/orders" className="inline-flex items-center gap-2 text-sm text-charcoal-500 hover:text-charcoal-900">
        <ArrowLeft className="size-4" /> Tableau
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="display text-4xl">n° {order.orderNumber}</h1>
        <Badge tone={order.type === "DINE_IN" ? "matcha" : "violet"}>{order.type === "DINE_IN" ? `Table ${order.table?.number}` : `Retrait ${order.collectionNumber ? formatCollectionNumber(order.collectionNumber) : "—"}`}</Badge>
        <Badge tone="espresso">{order.status}</Badge>
        <Badge tone={order.payment?.status === "SUCCEEDED" ? "matcha" : "amber"}>Paiement : {order.payment?.status ?? "—"}</Badge>
      </div>
      {order.needsAttention ? <Card className="p-4 text-sm text-ember-500 ring-ember-500/30">{order.attentionReason}</Card> : null}
      {order.customerNote ? <Card className="p-4 text-sm">Note client : {order.customerNote}</Card> : null}
      <Card className="divide-y divide-espresso-900/[0.06]">
        {order.items.map((i) => {
          const allergens = (i.allergenSnapshot as { code: string; presence: string }[]) ?? [];
          return (
            <div key={i.id} className="p-4">
              <div className="flex justify-between">
                <p className={i.unavailable ? "font-semibold line-through" : "font-semibold"}>
                  {i.quantity} × {i.productNameFr} {i.variantNameFr ? `· ${i.variantNameFr}` : ""}
                </p>
                <span className="tabular text-sm text-charcoal-500">{formatEur(i.lineTotalCents)}</span>
              </div>
              {i.options.length ? <p className="text-sm text-charcoal-700">{i.options.map((o) => o.valueNameFr).join(" · ")}</p> : null}
              <p className="mt-1 text-xs">
                {i.allergensVerified ? (allergens.length ? `Allergènes : ${allergens.map((a) => a.code).join(", ")}` : "Aucun allergène déclaré") : <span className="text-amber-500">Allergènes non vérifiés</span>}
              </p>
            </div>
          );
        })}
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-semibold">Historique</h2>
        <ol className="space-y-1 text-sm">
          {order.statusEvents.map((e) => (
            <li key={e.id} className="flex justify-between text-charcoal-700">
              <span>
                {e.fromStatus ?? "—"} → {e.toStatus} {e.reason ? `(${e.reason})` : ""}
              </span>
              <span className="text-charcoal-500">{formatParisDateTime(e.createdAt)}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
