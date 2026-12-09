import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { resolveStaff } from "@/lib/auth/session";
import { MfaGate } from "@/components/employee/mfa-gate";

export const metadata: Metadata = { title: "Vérification", robots: { index: false } };

/** After password sign-in: owners/admins must pass TOTP (AAL2); employees go to the kitchen. */
export default async function MfaPage() {
  const r = await resolveStaff();
  if (r.kind === "anonymous") redirect("/staff/login");
  if (r.kind === "no_access") redirect("/staff/login?error=no_access");
  if (r.kind === "ok") redirect(r.staff.role === "EMPLOYEE" ? "/kitchen" : "/admin");
  return <MfaGate />;
}
