import Link from "next/link";
import { prisma } from "@/lib/database/prisma";
import { requireStaffPage } from "@/lib/auth/session";
import { formatParisDateTime } from "@/lib/time";
import { DataTable } from "@/components/ui/data";
import { PageHeader } from "@/components/admin/action-button";

const PAGE = 100;

/** Append-only audit trail (database trigger blocks edits and deletions). */
export default async function AuditLogsPage({ searchParams }: { searchParams: Promise<{ page?: string; action?: string }> }) {
  await requireStaffPage("audit:view");
  const params = await searchParams;
  const page = Math.max(0, Number(params.page ?? 0) || 0);
  const action = params.action && /^[a-z_.]+$/.test(params.action) ? params.action : undefined;
  const logs = await prisma.auditLog.findMany({
    where: action ? { action: { startsWith: action } } : undefined,
    orderBy: { createdAt: "desc" },
    skip: page * PAGE,
    take: PAGE,
    include: { actor: { select: { displayName: true } } },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Journal d'audit" description="Actions sensibles : prix, remboursements, rôles, QR codes, paramètres, exports. Non modifiable.">
        {["product", "refund", "employee", "table", "settings", "order"].map((a) => (
          <Link key={a} href={`/admin/audit-logs?action=${a}`} className={`inline-flex h-9 items-center rounded-full px-3 text-sm ${action === a ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
            {a}
          </Link>
        ))}
      </PageHeader>
      <DataTable
        rows={logs}
        rowKey={(l) => l.id}
        columns={[
          { key: "date", header: "Date", cell: (l) => formatParisDateTime(l.createdAt) },
          { key: "actor", header: "Par", cell: (l) => l.actor?.displayName ?? "système" },
          { key: "action", header: "Action", cell: (l) => <code className="text-xs">{l.action}</code> },
          { key: "entity", header: "Objet", cell: (l) => <span className="text-xs text-charcoal-500">{l.entityType} {l.entityId?.slice(0, 8)}</span> },
          { key: "meta", header: "Détails", cell: (l) => <code className="block max-w-md truncate text-xs text-charcoal-500">{JSON.stringify(l.metadata)}</code> },
        ]}
      />
      <div className="flex justify-between text-sm">
        {page > 0 ? <Link href={`/admin/audit-logs?page=${page - 1}${action ? `&action=${action}` : ""}`}>← Plus récents</Link> : <span />}
        {logs.length === PAGE ? <Link href={`/admin/audit-logs?page=${page + 1}${action ? `&action=${action}` : ""}`}>Plus anciens →</Link> : null}
      </div>
    </div>
  );
}
