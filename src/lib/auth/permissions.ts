/** Role-based permissions (least privilege). Checked server-side on every protected operation. */

export const ROLES = ["OWNER", "ADMIN", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "kitchen:view",
  "orders:advance",
  "orders:report_unavailable",
  "orders:cancel",
  "tables:occupancy",
  "tables:manage",
  "menu:manage",
  "menu:approve",
  "inventory:manage",
  "refunds:create",
  "payments:view",
  "reports:view",
  "employees:manage",
  "settings:manage",
  "audit:view",
  "network:revoke",
  "privacy:manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const EMPLOYEE: Permission[] = ["kitchen:view", "orders:advance", "orders:report_unavailable", "tables:occupancy"];

const ADMIN: Permission[] = [
  ...EMPLOYEE,
  "orders:cancel",
  "tables:manage",
  "menu:manage",
  "menu:approve",
  "inventory:manage",
  "refunds:create",
  "payments:view",
  "reports:view",
  "employees:manage",
  "audit:view",
  "network:revoke",
  "privacy:manage",
];

const OWNER: Permission[] = [...ADMIN, "settings:manage"];

const MATRIX: Record<Role, ReadonlySet<Permission>> = {
  EMPLOYEE: new Set(EMPLOYEE),
  ADMIN: new Set(ADMIN),
  OWNER: new Set(OWNER),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return MATRIX[role].has(permission);
}

/** Privileged roles must have completed MFA (Supabase AAL2) for every request. */
export function requiresMfa(role: Role): boolean {
  return role === "OWNER" || role === "ADMIN";
}

/**
 * Who may grant which role. Prevents privilege escalation:
 *  - nobody can change their own role;
 *  - an ADMIN can only create or modify EMPLOYEE accounts;
 *  - only an OWNER can grant ADMIN or OWNER.
 */
export function canAssignRole(actor: { role: Role; userId: string }, target: { userId: string; currentRole: Role | null }, newRole: Role): boolean {
  if (actor.userId === target.userId) return false;
  if (actor.role === "OWNER") return true;
  if (actor.role === "ADMIN") return newRole === "EMPLOYEE" && (target.currentRole === null || target.currentRole === "EMPLOYEE");
  return false;
}

export function canRevokeAccess(actor: { role: Role; userId: string }, target: { userId: string; role: Role }): boolean {
  if (actor.userId === target.userId) return false;
  if (actor.role === "OWNER") return true;
  if (actor.role === "ADMIN") return target.role === "EMPLOYEE";
  return false;
}
