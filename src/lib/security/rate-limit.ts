import "server-only";
import { prisma } from "@/lib/database/prisma";
import { ApiError } from "@/lib/http";

/**
 * Fixed-window rate limiter stored in PostgreSQL, so it holds across all Vercel
 * instances without an extra service. One atomic upsert per check.
 */

export const LIMITS = {
  orderCreate: { limit: 6, windowSec: 60 },
  orderCreateDaily: { limit: 60, windowSec: 86_400 },
  qrScan: { limit: 20, windowSec: 60 },
  qrInvalid: { limit: 5, windowSec: 600 },
  networkAuthorize: { limit: 10, windowSec: 600 },
  orderRead: { limit: 120, windowSec: 60 },
  paymentRetry: { limit: 10, windowSec: 600 },
  privacyRequest: { limit: 3, windowSec: 3600 },
  staffLogin: { limit: 10, windowSec: 900 },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function hit(name: LimitName, subject: string): Promise<{ allowed: boolean; count: number; limit: number }> {
  const { limit, windowSec } = LIMITS[name];
  const key = `${name}:${subject}`;
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."windowStart" < now() - (${windowSec}::int * interval '1 second') THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimitBucket"."windowStart" < now() - (${windowSec}::int * interval '1 second') THEN now() ELSE "RateLimitBucket"."windowStart" END
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 0);
  return { allowed: count <= limit, count, limit };
}

/** Reads the current count without incrementing (e.g. "is this client blocked after failed attempts?"). */
export async function isBlocked(name: LimitName, subject: string): Promise<boolean> {
  const { limit, windowSec } = LIMITS[name];
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    SELECT "count" FROM "RateLimitBucket"
    WHERE "key" = ${`${name}:${subject}`} AND "windowStart" >= now() - (${windowSec}::int * interval '1 second')`;
  return Number(rows[0]?.count ?? 0) >= limit;
}

export async function enforce(name: LimitName, subject: string): Promise<void> {
  const result = await hit(name, subject);
  if (!result.allowed) throw new ApiError(429, "RATE_LIMITED", { retryAfterSec: LIMITS[name].windowSec });
}

/** Housekeeping: called by the retention cron. */
export async function purgeExpiredBuckets(): Promise<number> {
  return prisma.$executeRaw`DELETE FROM "RateLimitBucket" WHERE "windowStart" < now() - interval '2 days'`;
}
