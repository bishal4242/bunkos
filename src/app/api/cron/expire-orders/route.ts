import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { constantTimeEqual } from "@/lib/security/crypto";
import { log } from "@/lib/logger";
import { expireStaleOrders } from "@/services/payment-service";

export const dynamic = "force-dynamic";

/** Vercel Cron (daily on Hobby, every 10 min recommended on Pro): cancel abandoned PaymentIntents and expire their orders. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!constantTimeEqual(auth, `Bearer ${env().CRON_SECRET}`)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const result = await expireStaleOrders();
  log.info("cron_expire_orders", result);
  return NextResponse.json(result);
}
