import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { currentNetworkProvider } from "@/services/network-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — liveness + readiness for uptime monitors.
 * Reports configuration gaps without revealing secrets.
 */
export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "unreachable";
  }
  let networkAuth = "unknown";
  try {
    networkAuth = currentNetworkProvider().isConfigured() ? "configured" : "not_configured";
  } catch {
    networkAuth = "env_invalid";
  }
  const ok = database === "ok";
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      database,
      networkAuth,
      stripeMode: !process.env.STRIPE_SECRET_KEY ? "not_configured" : process.env.STRIPE_SECRET_KEY.startsWith("sk_live_") ? "live" : "test",
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      ms: Date.now() - started,
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
