import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import { ipHash } from "@/lib/security/request";
import { hit, isBlocked } from "@/lib/security/rate-limit";
import { startTableSession } from "@/services/table-service";

export const dynamic = "force-dynamic";

/**
 * GET /t/:token — target of the printed table QR code.
 * Validates the token server-side, creates a verified table session cookie and redirects to
 * the menu. After 5 invalid tokens in 10 minutes a client is blocked, which (on top of
 * 256-bit tokens) makes guessing or enumerating codes pointless.
 */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const base = env().APP_URL;
  const subject = ipHash(req.headers);

  const scans = await hit("qrScan", subject);
  if (!scans.allowed || (await isBlocked("qrInvalid", subject))) {
    return NextResponse.redirect(new URL("/?error=too_many_attempts", base), 303);
  }

  const table = await startTableSession(token);
  if (!table) {
    await hit("qrInvalid", subject);
    log.warn("qr_invalid", { ipHash: subject });
    return NextResponse.redirect(new URL("/?error=invalid_table", base), 303);
  }
  return NextResponse.redirect(new URL(`/menu?table=${table.tableNumber}`, base), 303);
}
