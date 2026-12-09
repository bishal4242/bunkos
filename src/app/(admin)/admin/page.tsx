import Link from "next/link";
import { AlertTriangle, ClipboardCheck, WifiOff, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/database/prisma";
import { formatEur } from "@/lib/money";
import { parisServiceDate } from "@/lib/time";
import { Card, Stat } from "@/components/ui/primitives";
import { BarChart } from "@/components/ui/data";
import { PageHeader } from "@/components/admin/action-button";
import { lastDays, revenueSeries, summary } from "@/services/analytics-service";
import { currentNetworkProvider } from "@/services/network-service";
import { getSettings } from "@/services/settings-service";

export default async function AdminOverview() {
  const today = parisServiceDate();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  // Paris midnight ≈ UTC midnight − 1/2 h; use a generous window and filter by serviceDate instead.
  const [todayOrders, week, series, pending, attention, settings] = await Promise.all([
    prisma.order.aggregate({ where: { serviceDate: today, status: { in: ["PAID", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"] } }, _sum: { totalCents: true }, _count: true }),
    summary(lastDays(7)),
    revenueSeries(lastDays(14), "day"),
    prisma.product.count({ where: { status: "PENDING_APPROVAL" } }),
    prisma.order.findMany({ where: { needsAttention: true, serviceDate: { gte: new Date(today.getTime() - 7 * 86_400_000), lt: tomorrow } }, orderBy: { createdAt: "desc" }, take: 10 }),
    getSettings(),
  ]);
  const networkConfigured = currentNetworkProvider().isConfigured();
  const count = todayOrders._count;
  const revenue = todayOrders._sum.totalCents ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader title="Vue d'ensemble" description="Activité du jour et points d'attention." />

      <div className="space-y-2">
        {settings.requireNetworkAuth && !networkConfigured ? (
          <Card className="flex items-start gap-3 p-4 text-sm ring-amber-500/30">
            <WifiOff className="mt-0.5 size-4 text-amber-500" />
            <p>
              <strong>Commande en ligne bloquée :</strong> l&apos;authentification Wi-Fi invités est exigée mais aucun adaptateur routeur n&apos;est configuré (comportement « fail closed »). Voir docs/router-integration.md.
            </p>
          </Card>
        ) : null}
        {!settings.vatVerified ? (
          <Card className="flex items-start gap-3 p-4 text-sm ring-amber-500/30">
            <ShieldAlert className="mt-0.5 size-4 text-amber-500" />
            <p>Les taux de TVA n&apos;ont pas encore été confirmés par la direction. Vérifiez-les dans Paramètres.</p>
          </Card>
        ) : null}
        {pending > 0 ? (
          <Link href="/admin/menu" className="block">
            <Card className="flex items-center gap-3 p-4 text-sm transition hover:shadow-lift">
              <ClipboardCheck className="size-4 text-violet-700" />
              <p>
                <strong>{pending} produits</strong> attendent votre validation avant d&apos;apparaître aux clients.
              </p>
            </Card>
          </Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Chiffre d'affaires aujourd'hui" value={formatEur(revenue)} accent="espresso" />
        <Stat label="Commandes aujourd'hui" value={String(count)} accent="violet" />
        <Stat label="Panier moyen (7 j)" value={formatEur(week.averageOrderCents)} accent="matcha" />
        <Stat label="Net 7 jours" value={formatEur(week.netCents)} hint={`dont remboursements ${formatEur(week.refundsCents)}`} />
      </div>

      <Card className="p-6">
        <h2 className="mb-4 text-sm font-semibold">Chiffre d&apos;affaires — 14 derniers jours</h2>
        <BarChart data={series.map((s) => ({ label: s.bucket.slice(5), value: s.grossCents }))} format={(v) => formatEur(v)} label="Chiffre d'affaires quotidien" />
      </Card>

      <Card className="p-6">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="size-4 text-ember-500" /> Commandes à traiter
        </h2>
        {attention.length === 0 ? (
          <p className="text-sm text-charcoal-500">Rien à signaler.</p>
        ) : (
          <ul className="divide-y divide-espresso-900/[0.06] text-sm">
            {attention.map((o) => (
              <li key={o.id} className="flex items-center justify-between py-2">
                <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">
                  n° {o.orderNumber} · {o.serviceDate.toISOString().slice(0, 10)}
                </Link>
                <span className="text-charcoal-500">{o.attentionReason}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
