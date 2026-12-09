import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { constantTimeEqual } from "@/lib/security/crypto";
import { log } from "@/lib/logger";
import { purgeExpiredBuckets } from "@/lib/security/rate-limit";
import { applyRetention } from "@/services/privacy-service";

export const dynamic = "force-dynamic";

/** Vercel Cron (daily): GDPR retention — delete expired sessions and minimise old order data. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!constantTimeEqual(auth, `Bearer ${env().CRON_SECRET}`)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const result = await applyRetention();
  const buckets = await purgeExpiredBuckets();
  log.info("cron_retention", { ...result, buckets });
  return NextResponse.json({ ...result, buckets });
}
