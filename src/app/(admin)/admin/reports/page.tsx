import Link from "next/link";
import { requireStaffPage } from "@/lib/auth/session";
import { formatEur } from "@/lib/money";
import { Card, Stat } from "@/components/ui/primitives";
import { BarChart, DataTable } from "@/components/ui/data";
import { PageHeader } from "@/components/admin/action-button";
import { lastDays, peakHours, popularProducts, revenueSeries, summary } from "@/services/analytics-service";

const PERIODS = { "7": "7 jours", "30": "30 jours", "90": "90 jours", "365": "12 mois" } as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireStaffPage("reports:view");
  const daysParam = (await searchParams).days;
  const days = daysParam && daysParam in PERIODS ? Number(daysParam) : 30;
  const range = lastDays(days);
  const bucket = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const [totals, series, products, hours] = await Promise.all([summary(range), revenueSeries(range, bucket), popularProducts(range), peakHours(range)]);

  return (
    <div className="space-y-8">
      <PageHeader title="Rapports" description="Chiffres TTC sur commandes payées. Fuseau Europe/Paris.">
        {Object.entries(PERIODS).map(([d, label]) => (
          <Link key={d} href={`/admin/reports?days=${d}`} className={`inline-flex h-9 items-center rounded-full px-4 text-sm ${Number(d) === days ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
            {label}
          </Link>
        ))}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Chiffre d'affaires" value={formatEur(totals.grossCents)} hint={`Net de remboursements : ${formatEur(totals.netCents)}`} accent="espresso" />
        <Stat label="Commandes" value={String(totals.orders)} accent="violet" />
        <Stat label="Panier moyen" value={formatEur(totals.averageOrderCents)} accent="matcha" />
        <Stat label="Remboursements" value={formatEur(totals.refundsCents)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Stat label="Sur place" value={formatEur(totals.dineInCents)} hint={totals.grossCents ? `${Math.round((totals.dineInCents / totals.grossCents) * 100)} %` : undefined} accent="matcha" />
        <Stat label="À emporter" value={formatEur(totals.takeawayCents)} hint={totals.grossCents ? `${Math.round((totals.takeawayCents / totals.grossCents) * 100)} %` : undefined} accent="violet" />
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Chiffre d&apos;affaires par {bucket === "day" ? "jour" : bucket === "week" ? "semaine" : "mois"}</h2>
          <a className="text-xs text-violet-700 hover:underline" href={`/api/admin/reports/export?report=revenue&days=${days}`}>
            CSV
          </a>
        </div>
        <BarChart data={series.map((s) => ({ label: s.bucket.slice(5), value: s.grossCents }))} format={(v) => formatEur(v)} label="Chiffre d'affaires" />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 text-sm font-semibold">Heures de pointe (commandes)</h2>
          <BarChart data={hours.map((h) => ({ label: `${h.hour}h`, value: h.orders }))} format={(v) => `${v} commandes`} label="Commandes par heure" />
        </Card>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Produits les plus vendus</h2>
            <a className="text-xs text-violet-700 hover:underline" href={`/api/admin/reports/export?report=products&days=${days}`}>
              CSV
            </a>
          </div>
          <DataTable
            rows={products}
            rowKey={(p) => p.slug}
            empty="Pas encore de ventes sur la période."
            columns={[
              { key: "name", header: "Produit", cell: (p) => p.name },
              { key: "q", header: "Qté", cell: (p) => p.quantity, align: "right" },
              { key: "rev", header: "CA", cell: (p) => formatEur(p.revenueCents), align: "right" },
            ]}
          />
        </div>
      </div>
      <p className="text-xs text-charcoal-500">
        Export complet des commandes : <a className="text-violet-700 hover:underline" href={`/api/admin/reports/export?report=orders&days=${days}`}>orders.csv</a>
      </p>
    </div>
  );
}
