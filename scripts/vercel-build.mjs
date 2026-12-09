/**
 * Vercel build: one command that prepares everything.
 *  1. Maps the Supabase integration's variables (POSTGRES_PRISMA_URL, POSTGRES_URL_NON_POOLING)
 *     to Prisma's DATABASE_URL / DIRECT_URL when those are not set explicitly.
 *  2. prisma generate + migrate deploy (only applies pending migrations; never resets data).
 *  3. Applies the Realtime/RLS policies, seeds roles + hours + the BUNA menu (idempotent),
 *     creates the first owner and the photo bucket if OWNER_* variables are set.
 *  4. next build.
 * Steps 3 are best-effort: a failure there is logged but does not block the site.
 */
import { execSync } from "node:child_process";

const env = { ...process.env };
env.DATABASE_URL ||= env.POSTGRES_PRISMA_URL;
env.DIRECT_URL ||= env.POSTGRES_URL_NON_POOLING || env.DATABASE_URL;

if (!env.DATABASE_URL) {
  console.error(
    "\n✖ No database configured.\n" +
      "  Easiest: Vercel → your project → Storage → Create Database → Supabase (connect it to this project), then redeploy.\n" +
      "  Or set DATABASE_URL and DIRECT_URL yourself (see .env.example).\n",
  );
  process.exit(1);
}

function run(label, command, { optional = false } = {}) {
  console.log(`\n▶ ${label}`);
  try {
    execSync(command, { stdio: "inherit", env });
  } catch {
    if (!optional) {
      console.error(`✖ ${label} failed`);
      process.exit(1);
    }
    console.warn(`⚠ ${label} failed — continuing (fix later; the site still deploys)`);
  }
}

run("Generate Prisma client", "prisma generate");
run("Apply database migrations", "prisma migrate deploy");
run("Apply Realtime and RLS policies", "prisma db execute --file supabase/realtime-policies.sql --schema prisma/schema.prisma", { optional: true });
run("Seed roles, opening hours and the BUNA menu", "tsx prisma/seed.ts", { optional: true });
run("Create first owner and photo bucket (if OWNER_* set)", "tsx scripts/bootstrap-owner.ts --if-needed", { optional: true });
run("Build Next.js", "next build");
