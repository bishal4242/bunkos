import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { formatEur } from "@/lib/money";
import { formatParisDateTime } from "@/lib/time";
import { formatCollectionNumber } from "@/features/orders/estimate";
import { ORDER_STATUSES, type OrderStatus } from "@/features/orders/state-machine";
import { Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { PageHeader } from "@/components/admin/action-button";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; date?: string }> }) {
  const params = await searchParams;
  const where: Prisma.OrderWhereInput = {};
  if (params.status && (ORDER_STATUSES as readonly string[]).includes(params.status)) where.status = params.status as OrderStatus;
  if (params.type === "DINE_IN" || params.type === "TAKEAWAY") where.type = params.type;
  if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) where.serviceDate = new Date(`${params.date}T00:00:00Z`);
  const orders = await prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { table: { select: { number: true } }, payment: { select: { status: true, refundedCents: true } } } });

  const link = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...params, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/admin/orders${q.size ? `?${q}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Commandes" description="Les 200 dernières commandes correspondant aux filtres." />
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href={link({ status: undefined })} className={`rounded-full px-3 py-1.5 ${!params.status ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
          Tous statuts
        </Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={link({ status: s })} className={`rounded-full px-3 py-1.5 ${params.status === s ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
            {s}
          </Link>
        ))}
        <span className="mx-2 w-px bg-espresso-900/10" />
        {(["DINE_IN", "TAKEAWAY"] as const).map((t) => (
          <Link key={t} href={link({ type: params.type === t ? undefined : t })} className={`rounded-full px-3 py-1.5 ${params.type === t ? "bg-violet-700 text-white" : "bg-white ring-1 ring-espresso-900/10"}`}>
            {t === "DINE_IN" ? "Sur place" : "À emporter"}
          </Link>
        ))}
        <form className="ml-auto">
          {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
          {params.type ? <input type="hidden" name="type" value={params.type} /> : null}
          <input type="date" name="date" defaultValue={params.date} className="rounded-full bg-white px-3 py-1.5 ring-1 ring-espresso-900/10" aria-label="Jour de service" />
          <button className="ml-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-espresso-900/10">Filtrer</button>
        </form>
      </div>
      <DataTable
        rows={orders}
        rowKey={(o) => o.id}
        empty="Aucune commande."
        columns={[
          { key: "n", header: "N°", cell: (o) => <Link href={`/admin/orders/${o.id}`} className="font-semibold hover:underline">{o.orderNumber}</Link> },
          { key: "date", header: "Créée", cell: (o) => formatParisDateTime(o.createdAt) },
          { key: "type", header: "Type", cell: (o) => (o.type === "DINE_IN" ? `Table ${o.table?.number ?? "?"}` : o.collectionNumber ? `Retrait ${formatCollectionNumber(o.collectionNumber)}` : "À emporter") },
          { key: "status", header: "Statut", cell: (o) => <Badge tone={o.status === "COMPLETED" ? "matcha" : o.status === "CANCELLED" || o.status === "EXPIRED" ? "neutral" : "violet"}>{o.status}</Badge> },
          { key: "pay", header: "Paiement", cell: (o) => <Badge tone={o.payment?.status === "SUCCEEDED" ? "matcha" : "amber"}>{o.payment?.status ?? "—"}</Badge> },
          { key: "total", header: "Total", cell: (o) => formatEur(o.totalCents), align: "right" },
          { key: "ref", header: "Remboursé", cell: (o) => (o.payment?.refundedCents ? formatEur(o.payment.refundedCents) : "—"), align: "right" },
          { key: "att", header: "", cell: (o) => (o.needsAttention ? <Badge tone="ember">À traiter</Badge> : null) },
        ]}
      />
    </div>
  );
}
