import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";

/**
 * Server environment, validated once on first use. Secrets never reach client bundles:
 * only NEXT_PUBLIC_* values are exposed by Next.js, and this module imports "server-only".
 *
 * Zero-config on Vercel: when the Supabase integration (Vercel → Storage → Supabase) is
 * installed, its variable names are used as fallbacks, APP_URL comes from Vercel's system
 * variables, and the signing secrets are derived from SUPABASE_JWT_SECRET (one HMAC per
 * purpose, so each is different). Explicit variables always win.
 */

const secret = z.string().min(32, "must be at least 32 random characters");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
    APP_URL: z.string().url(),

    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().min(1).optional(),

    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
    PRODUCT_IMAGES_BUCKET: z.string().default("product-images"),

    // Optional until payments are switched on: without them, ordering shows "payment unavailable".
    STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/, "must be a Stripe secret or restricted key").optional(),
    STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, "must be a Stripe webhook signing secret").optional(),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().regex(/^pk_(test|live)_/).optional(),
    APPLE_PAY_DOMAIN_ASSOCIATION: z.string().optional(),

    TABLE_SESSION_SECRET: secret,
    NETWORK_SESSION_SECRET: secret,
    PSEUDONYM_SECRET: secret,
    CRON_SECRET: secret,

    NETWORK_AUTH_PROVIDER: z.string().default("unconfigured"),

    SENTRY_DSN: z.string().url().optional(),
  })
  .superRefine((env, ctx) => {
    const production = env.NODE_ENV === "production" && env.VERCEL_ENV !== "preview";
    if (production && !env.APP_URL.startsWith("https://")) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "must use HTTPS in production" });
    }
    const secrets = [env.TABLE_SESSION_SECRET, env.NETWORK_SESSION_SECRET, env.PSEUDONYM_SECRET, env.CRON_SECRET];
    if (new Set(secrets).size !== secrets.length) {
      ctx.addIssue({ code: "custom", path: ["TABLE_SESSION_SECRET"], message: "each signing secret must be different" });
    }
  });

export type ServerEnv = z.infer<typeof schema>;

const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

/** Applies fallbacks for the Vercel Supabase integration and Vercel system variables. */
export function resolveEnvironment(e: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const jwt = blank(e.SUPABASE_JWT_SECRET);
  const derive = (label: string) => (jwt ? createHmac("sha256", jwt).update(`buna-os:v1:${label}`).digest("base64url") : undefined);
  const vercelUrl =
    e.VERCEL_ENV === "production" && e.VERCEL_PROJECT_PRODUCTION_URL ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}` : e.VERCEL_URL ? `https://${e.VERCEL_URL}` : undefined;
  return {
    ...e,
    APP_URL: blank(e.APP_URL) ?? vercelUrl,
    DATABASE_URL: blank(e.DATABASE_URL) ?? blank(e.POSTGRES_PRISMA_URL),
    DIRECT_URL: blank(e.DIRECT_URL) ?? blank(e.POSTGRES_URL_NON_POOLING),
    NEXT_PUBLIC_SUPABASE_URL: blank(e.NEXT_PUBLIC_SUPABASE_URL) ?? blank(e.SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: blank(e.NEXT_PUBLIC_SUPABASE_ANON_KEY) ?? blank(e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    SUPABASE_SERVICE_ROLE_KEY: blank(e.SUPABASE_SERVICE_ROLE_KEY) ?? blank(e.SUPABASE_SECRET_KEY),
    STRIPE_SECRET_KEY: blank(e.STRIPE_SECRET_KEY),
    STRIPE_WEBHOOK_SECRET: blank(e.STRIPE_WEBHOOK_SECRET),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: blank(e.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY),
    TABLE_SESSION_SECRET: blank(e.TABLE_SESSION_SECRET) ?? derive("table-session"),
    NETWORK_SESSION_SECRET: blank(e.NETWORK_SESSION_SECRET) ?? derive("network-session"),
    PSEUDONYM_SECRET: blank(e.PSEUDONYM_SECRET) ?? derive("pseudonym"),
    CRON_SECRET: blank(e.CRON_SECRET) ?? derive("cron"),
  };
}

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(resolveEnvironment(process.env));
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment — ${problems}`);
  }
  cached = parsed.data;
  return cached;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview";
}
