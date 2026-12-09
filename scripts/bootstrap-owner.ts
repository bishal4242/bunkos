/**
 * Creates the first OWNER account (run once per environment):
 *   OWNER_EMAIL=gerant@buna-cs.fr OWNER_NAME="Prénom Nom" pnpm owner:bootstrap
 * Sends a Supabase invitation email; the owner sets a password and must enrol an
 * authenticator app (TOTP) at first login before accessing the admin.
 */
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const name = process.env.OWNER_NAME?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const appUrl = process.env.APP_URL;
  if (!email || !name || !url || !key || !appUrl) throw new Error("Set OWNER_EMAIL, OWNER_NAME, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_URL");

  const existingOwner = await prisma.employee.findFirst({ where: { role: { key: "OWNER" }, active: true } });
  if (existingOwner) throw new Error("An active OWNER already exists. Add further accounts from /admin/employees.");

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, { redirectTo: `${appUrl}/staff/login` });
  if (error || !data.user) throw error ?? new Error("Invitation failed");

  const role = await prisma.role.findUniqueOrThrow({ where: { key: "OWNER" } });
  await prisma.user.create({
    data: { authUserId: data.user.id, email, displayName: name, employee: { create: { roleId: role.id } } },
  });
  await prisma.auditLog.create({ data: { action: "employee.owner_bootstrapped", entityType: "User", metadata: { email } } });
  console.log(`Invitation sent to ${email}.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
