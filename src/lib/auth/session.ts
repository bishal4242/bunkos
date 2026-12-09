import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/database/prisma";
import { ApiError } from "@/lib/http";
import { hasPermission, requiresMfa, type Permission, type Role } from "./permissions";
import { supabaseServer } from "./supabase-server";

export type StaffContext = {
  userId: string; // our User.id
  authUserId: string;
  email: string;
  displayName: string;
  role: Role;
  mfaSatisfied: boolean;
};

type Resolution =
  | { kind: "anonymous" }
  | { kind: "no_access" } // authenticated with Supabase but not an active employee
  | { kind: "mfa_required"; staff: StaffContext }
  | { kind: "ok"; staff: StaffContext };

/**
 * Resolves the current staff member. `getUser()` validates the JWT with Supabase Auth
 * (never trust the cookie alone). Role and active flag come from our database, so revoking
 * an employee takes effect on their next request.
 */
export const resolveStaff = cache(async (): Promise<Resolution> => {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { kind: "anonymous" };

  const user = await prisma.user.findUnique({
    where: { authUserId: data.user.id },
    include: { employee: { include: { role: true } } },
  });
  if (!user?.employee || !user.employee.active || user.employee.revokedAt) return { kind: "no_access" };

  const role = user.employee.role.key as Role;
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const mfaSatisfied = aal?.currentLevel === "aal2";
  const staff: StaffContext = {
    userId: user.id,
    authUserId: data.user.id,
    email: user.email,
    displayName: user.displayName,
    role,
    mfaSatisfied,
  };
  if (requiresMfa(role) && !mfaSatisfied) return { kind: "mfa_required", staff };
  return { kind: "ok", staff };
});

/** For Server Components / Server Actions: redirects instead of throwing. */
export async function requireStaffPage(permission: Permission): Promise<StaffContext> {
  const r = await resolveStaff();
  if (r.kind === "anonymous") redirect("/staff/login");
  if (r.kind === "no_access") redirect("/staff/login?error=no_access");
  if (r.kind === "mfa_required") redirect("/staff/mfa");
  if (!hasPermission(r.staff.role, permission)) redirect("/staff/forbidden");
  return r.staff;
}

/** For route handlers and Server Actions: throws ApiError (401/403). */
export async function requireStaffApi(permission: Permission): Promise<StaffContext> {
  const r = await resolveStaff();
  if (r.kind === "anonymous") throw new ApiError(401, "UNAUTHENTICATED");
  if (r.kind === "no_access") throw new ApiError(403, "NO_STAFF_ACCESS");
  if (r.kind === "mfa_required") throw new ApiError(403, "MFA_REQUIRED");
  if (!hasPermission(r.staff.role, permission)) throw new ApiError(403, "FORBIDDEN");
  return r.staff;
}
