/**
 * Integration test environment. Requires a dedicated, migrated PostgreSQL database:
 *   TEST_DATABASE_URL=postgresql://... pnpm prisma migrate deploy   (with DATABASE_URL/DIRECT_URL pointing to it)
 *   TEST_DATABASE_URL=postgresql://... pnpm test:integration
 * Every test file truncates the tables it uses. NEVER point this at production.
 */
import { beforeAll, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is required for integration tests");
if (/prod|production/i.test(url)) throw new Error("Refusing to run integration tests against a production-looking database URL");

Object.assign(process.env, {
  DATABASE_URL: url,
  DIRECT_URL: url,
  APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "https://test-project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key-test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key-test",
  STRIPE_SECRET_KEY: process.env.STRIPE_TEST_SECRET_KEY ?? "sk_test_placeholder_for_offline_tests",
  STRIPE_WEBHOOK_SECRET: "whsec_test_secret_for_signature_tests",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_placeholder",
  TABLE_SESSION_SECRET: "table-secret-table-secret-table-secret-01",
  NETWORK_SESSION_SECRET: "network-secret-network-secret-network-02",
  PSEUDONYM_SECRET: "pseudonym-secret-pseudonym-secret-pseud-03",
  CRON_SECRET: "cron-secret-cron-secret-cron-secret-cron-04",
  NETWORK_AUTH_PROVIDER: "development",
});

// Realtime broadcast is best-effort; tests assert database state, not the HTTP call.
beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 202 })));
});
