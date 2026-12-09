/**
 * Creates the first OWNER account and the product-photo bucket.
 *   OWNER_EMAIL=… OWNER_NAME=… OWNER_PASSWORD='12+ chars' pnpm owner:bootstrap   → account with that password
 *   OWNER_EMAIL=… OWNER_NAME=… pnpm owner:bootstrap                             → Supabase invitation email
 * With --if-needed (used by the Vercel build): does nothing when OWNER_EMAIL is not set or an
 * owner already exists, and never fails the build.
 * The owner must enrol an authenticator app (TOTP) at first login before accessing the admin.
 */
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();
const ifNeeded = process.argv.includes("--if-needed");
const e = process.env;

async function main() {
  const email = e.OWNER_EMAIL?.trim().toLowerCase();
  const name = e.OWNER_NAME?.trim() || "Propriétaire";
  const url = e.NEXT_PUBLIC_SUPABASE_URL || e.SUPABASE_URL;
  const key = e.SUPABASE_SERVICE_ROLE_KEY || e.SUPABASE_SECRET_KEY;
  const appUrl =
    e.APP_URL ||
    (e.VERCEL_ENV === "production" && e.VERCEL_PROJECT_PRODUCTION_URL ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}` : e.VERCEL_URL ? `https://${e.VERCEL_URL}` : "http://localhost:3000");

  if (!url || !key) {
    if (ifNeeded) return console.log("Supabase not configured yet — skipping owner/bucket setup.");
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or install the Vercel Supabase integration).");
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  // Public bucket for product photos (idempotent).
  const bucket = e.PRODUCT_IMAGES_BUCKET || "product-images";
  const { error: bucketError } = await supabase.storage.createBucket(bucket, { public: true, fileSizeLimit: "5MB", allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"] });
  if (bucketError && !/already exists/i.test(bucketError.message)) console.warn(`Bucket: ${bucketError.message}`);

  if (!email) {
    if (ifNeeded) return console.log("OWNER_EMAIL not set — skipping owner creation.");
    throw new Error("Set OWNER_EMAIL (and OWNER_NAME, optionally OWNER_PASSWORD).");
  }
  const existingOwner = await prisma.employee.findFirst({ where: { role: { key: "OWNER" }, active: true } });
  if (existingOwner) {
    if (ifNeeded) return console.log("An owner already exists — nothing to do.");
    throw new Error("An active OWNER already exists. Add further accounts from /admin/employees.");
  }

  const password = e.OWNER_PASSWORD;
  if (password !== undefined && password.length < 12) throw new Error("OWNER_PASSWORD must be at least 12 characters");
  const { data, error } = password
    ? await supabase.auth.admin.createUser({ email, password, email_confirm: true })
    : await supabase.auth.admin.inviteUserByEmail(email, { redirectTo: `${appUrl}/staff/login` });
  if (error || !data.user) throw error ?? new Error("Account creation failed");

  const role = await prisma.role.upsert({ where: { key: "OWNER" }, update: {}, create: { key: "OWNER", label: "Propriétaire", description: "Accès complet" } });
  await prisma.user.create({ data: { authUserId: data.user.id, email, displayName: name, employee: { create: { roleId: role.id } } } });
  await prisma.auditLog.create({ data: { action: "employee.owner_bootstrapped", entityType: "User", metadata: { email } } });
  console.log(password ? `Owner account created for ${email}. Sign in at ${appUrl}/staff/login` : `Invitation sent to ${email}.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = ifNeeded ? 0 : 1;
  })
  .finally(() => prisma.$disconnect());
