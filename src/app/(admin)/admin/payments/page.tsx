import Link from "next/link";
import { formatEur } from "@/lib/money";
import { formatParisDateTime } from "@/lib/time";
import { Badge, Stat } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { PageHeader } from "@/components/admin/action-button";
import { lastDays, paymentsReport, summary } from "@/services/analytics-service";

export default async function PaymentsPage() {
  const range = lastDays(30);
  const [payments, totals] = await Promise.all([paymentsReport(range), summary(range)]);
  const failed = payments.filter((p) => p.status === "FAILED").length;
  const stuck = payments.filter((p) => p.status === "PROCESSING" || (p.status === "REQUIRES_PAYMENT" && p.order.status === "PENDING_PAYMENT")).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Paiements" description="30 derniers jours. Une commande n'est payée que lorsqu'un webhook Stripe signé l'a confirmée.">
        <a href="/api/admin/reports/export?report=payments&days=30" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-sm ring-1 ring-espresso-900/10">
          Export CSV
        </a>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Encaissé" value={formatEur(totals.grossCents)} accent="espresso" />
        <Stat label="Remboursé" value={formatEur(totals.refundsCents)} />
        <Stat label="Échecs" value={String(failed)} accent="violet" />
        <Stat label="En attente" value={String(stuck)} hint="à resynchroniser si cela dure" accent="matcha" />
      </div>
      <DataTable
        rows={payments}
        rowKey={(p) => p.id}
        columns={[
          { key: "date", header: "Date", cell: (p) => formatParisDateTime(p.createdAt) },
          { key: "order", header: "Commande", cell: (p) => <Link className="font-medium hover:underline" href={`/admin/orders/${p.orderId}`}>n° {p.order.orderNumber}</Link> },
          { key: "amount", header: "Montant", cell: (p) => formatEur(p.amountCents), align: "right" },
          { key: "status", header: "Statut", cell: (p) => <Badge tone={p.status === "SUCCEEDED" ? "matcha" : p.status === "FAILED" ? "ember" : "amber"}>{p.status}</Badge> },
          { key: "refunded", header: "Remboursé", cell: (p) => (p.refundedCents ? formatEur(p.refundedCents) : "—"), align: "right" },
          { key: "pi", header: "Stripe", cell: (p) => <code className="text-xs text-charcoal-500">{p.stripePaymentIntentId?.slice(0, 14) ?? "—"}</code> },
          { key: "fail", header: "", cell: (p) => (p.failureCode ? <span className="text-xs text-ember-500">{p.failureCode}</span> : null) },
        ]}
      />
    </div>
  );
}
