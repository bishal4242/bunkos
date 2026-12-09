import { prisma } from "@/lib/database/prisma";
import { requireStaffPage } from "@/lib/auth/session";
import { canAssignRole, canRevokeAccess, type Role } from "@/lib/auth/permissions";
import { formatParisDateTime } from "@/lib/time";
import { Badge, Card } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { InviteEmployee } from "@/components/admin/invite-employee";
import { changeRole, revokeEmployee } from "../actions";

const ROLE_LABEL: Record<Role, string> = { OWNER: "Propriétaire", ADMIN: "Administrateur", EMPLOYEE: "Employé" };

export default async function EmployeesPage() {
  const staff = await requireStaffPage("employees:manage");
  const [employees, activity] = await Promise.all([
    prisma.employee.findMany({ include: { user: true, role: true }, orderBy: [{ active: "desc" }, { createdAt: "asc" }] }),
    prisma.auditLog.findMany({ where: { actorUserId: { not: null } }, orderBy: { createdAt: "desc" }, take: 15, include: { actor: { select: { displayName: true } } } }),
  ]);
  const actor = { role: staff.role, userId: staff.userId };

  return (
    <div className="space-y-6">
      <PageHeader title="Équipe" description="Comptes nominatifs uniquement. Propriétaires et administrateurs doivent utiliser la double authentification.">
        <InviteEmployee allowedRoles={(["EMPLOYEE", "ADMIN", "OWNER"] as const).filter((r) => canAssignRole(actor, { userId: "new", currentRole: null }, r))} />
      </PageHeader>
      <DataTable
        rows={employees}
        rowKey={(e) => e.id}
        columns={[
          { key: "name", header: "Nom", cell: (e) => <span className="font-medium">{e.user.displayName}</span> },
          { key: "email", header: "E-mail", cell: (e) => <span className="text-charcoal-500">{e.user.email}</span> },
          { key: "role", header: "Rôle", cell: (e) => <Badge tone={e.role.key === "EMPLOYEE" ? "neutral" : "violet"}>{ROLE_LABEL[e.role.key]}</Badge> },
          { key: "status", header: "Accès", cell: (e) => <Badge tone={e.active ? "matcha" : "ember"}>{e.active ? "Actif" : "Révoqué"}</Badge> },
          {
            key: "actions",
            header: "",
            cell: (e) =>
              e.active ? (
                <div className="flex justify-end gap-1">
                  {(["EMPLOYEE", "ADMIN", "OWNER"] as const)
                    .filter((r) => r !== e.role.key && canAssignRole(actor, { userId: e.userId, currentRole: e.role.key }, r))
                    .map((r) => (
                      <ActionButton key={r} size="sm" variant="ghost" action={changeRole.bind(null, e.userId, r)} confirmText={`Passer ${e.user.displayName} en ${ROLE_LABEL[r]} ?`}>
                        → {ROLE_LABEL[r]}
                      </ActionButton>
                    ))}
                  {canRevokeAccess(actor, { userId: e.userId, role: e.role.key }) ? (
                    <ActionButton size="sm" variant="danger" action={revokeEmployee.bind(null, e.userId)} confirmText={`Révoquer immédiatement l'accès de ${e.user.displayName} ?`}>
                      Révoquer
                    </ActionButton>
                  ) : null}
                </div>
              ) : null,
          },
        ]}
      />
      <Card className="p-6">
        <h2 className="mb-3 text-sm font-semibold">Activité récente de l&apos;équipe</h2>
        <ul className="space-y-1.5 text-sm">
          {activity.map((a) => (
            <li key={a.id} className="flex justify-between gap-4">
              <span>
                <span className="font-medium">{a.actor?.displayName ?? "—"}</span> · {a.action}
              </span>
              <span className="text-charcoal-500">{formatParisDateTime(a.createdAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
