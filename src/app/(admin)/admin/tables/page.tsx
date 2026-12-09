import { prisma } from "@/lib/database/prisma";
import { formatParisTime } from "@/lib/time";
import { Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { TableForm } from "@/components/admin/table-form";
import { setOccupancy, setTableStatus } from "../actions";

export default async function TablesPage() {
  const tables = await prisma.coffeeTable.findMany({
    orderBy: { number: "asc" },
    include: {
      qrTokens: { where: { revokedAt: null }, select: { tokenHint: true, createdAt: true } },
      _count: { select: { orders: { where: { status: { in: ["PAID", "ACCEPTED", "PREPARING", "READY"] } } } } },
    },
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Tables" description="Occupation suivie séparément des commandes. Désactiver une table invalide ses sessions en cours.">
        <TableForm />
      </PageHeader>
      <DataTable
        rows={tables}
        rowKey={(t) => t.id}
        columns={[
          { key: "n", header: "Table", cell: (t) => <span className="display text-lg">{t.number}</span> },
          { key: "label", header: "Libellé", cell: (t) => t.label ?? "—" },
          { key: "seats", header: "Places", cell: (t) => t.seats, align: "right" },
          { key: "status", header: "Statut", cell: (t) => <Badge tone={t.status === "ACTIVE" ? "matcha" : "neutral"}>{t.status === "ACTIVE" ? "Active" : "Désactivée"}</Badge> },
          {
            key: "occ",
            header: "Occupation",
            cell: (t) => (
              <Badge tone={t.occupancy === "FREE" ? "neutral" : t.occupancy === "OCCUPIED" ? "violet" : "amber"}>
                {t.occupancy === "FREE" ? "Libre" : t.occupancy === "OCCUPIED" ? `Occupée${t.occupiedSince ? ` depuis ${formatParisTime(t.occupiedSince)}` : ""}` : "À débarrasser"}
              </Badge>
            ),
          },
          { key: "active", header: "En cours", cell: (t) => t._count.orders, align: "right" },
          { key: "qr", header: "QR", cell: (t) => (t.qrTokens[0] ? <code className="text-xs">{t.qrTokens[0].tokenHint}…</code> : <span className="text-xs text-amber-500">aucun</span>) },
          {
            key: "actions",
            header: "",
            cell: (t) => (
              <div className="flex justify-end gap-1">
                {t.occupancy !== "FREE" ? (
                  <ActionButton size="sm" variant="secondary" action={setOccupancy.bind(null, t.id, "FREE")}>
                    Libérer
                  </ActionButton>
                ) : null}
                {t.occupancy === "OCCUPIED" ? (
                  <ActionButton size="sm" variant="ghost" action={setOccupancy.bind(null, t.id, "NEEDS_CLEANING")}>
                    À débarrasser
                  </ActionButton>
                ) : null}
                <TableForm table={t} />
                <ActionButton
                  size="sm"
                  variant="ghost"
                  action={setTableStatus.bind(null, t.id, t.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}
                  confirmText={t.status === "ACTIVE" ? "Désactiver cette table ? Son QR code ne permettra plus de commander." : undefined}
                >
                  {t.status === "ACTIVE" ? "Désactiver" : "Réactiver"}
                </ActionButton>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
