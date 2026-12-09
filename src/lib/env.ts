import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once on first use. Secrets never reach client bundles:
 * only NEXT_PUBLIC_* values are exposed by Next.js, and this module imports "server-only".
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

    STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/, "must be a Stripe secret or restricted key"),
    STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, "must be a Stripe webhook signing secret"),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().regex(/^pk_(test|live)_/),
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

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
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
