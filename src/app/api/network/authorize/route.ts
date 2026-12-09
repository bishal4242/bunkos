import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import { ipHash } from "@/lib/security/request";
import { hit } from "@/lib/security/rate-limit";
import { authorizeNetworkSession } from "@/services/network-service";

export const dynamic = "force-dynamic";

/**
 * Captive-portal hand-off. After the router authenticates a device on the BUNA guest Wi-Fi,
 * the portal redirects the device here (GET) or calls here (POST) with a signed assertion.
 * The configured provider adapter verifies it; see docs/router-integration.md.
 * With no adapter configured this always refuses (fail closed).
 */
async function handle(req: Request): Promise<Response> {
  const base = env().APP_URL;
  const limited = await hit("networkAuthorize", ipHash(req.headers));
  if (!limited.allowed) return NextResponse.redirect(new URL("/?network=rate_limited", base), 303);

  const url = new URL(req.url);
  let body: unknown;
  if (req.method === "POST") {
    const type = req.headers.get("content-type") ?? "";
    body = type.includes("application/json") ? await req.json().catch(() => undefined) : Object.fromEntries(await req.formData().catch(() => new FormData()));
  }
  const result = await authorizeNetworkSession({ query: url.searchParams, headers: req.headers, body, now: new Date() });
  if (!result.ok) {
    log.warn("network_authorize_rejected", { reason: result.reason });
    return NextResponse.redirect(new URL(`/?network=${encodeURIComponent(result.reason)}`, base), 303);
  }
  return NextResponse.redirect(new URL("/?network=ok", base), 303);
}

export const GET = handle;
export const POST = handle;
