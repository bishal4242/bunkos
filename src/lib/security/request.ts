import "server-only";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/http";
import { pseudonymize } from "./crypto";

/**
 * Client IP as seen by Vercel's edge. Used only for rate limiting and stored only as a keyed
 * hash. IP addresses are never used to decide whether someone is on the guest Wi-Fi.
 */
type HeaderReader = Pick<Headers, "get">;

export function clientIp(headers: HeaderReader): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "0.0.0.0";
}

export function ipHash(headers: HeaderReader): string {
  return pseudonymize(env().PSEUDONYM_SECRET, `ip:${clientIp(headers)}`);
}

/**
 * CSRF defence for cookie-authenticated JSON endpoints: state-changing requests must come
 * from our own origin. (Server Actions get the same check from Next.js itself.)
 * Cookies are also SameSite=Lax and the API only accepts application/json bodies.
 */
export function assertSameOrigin(req: Request): void {
  const allowed = new Set([new URL(env().APP_URL).origin]);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host) allowed.add(`${req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")}://${host}`);
  const origin = req.headers.get("origin");
  if (origin) {
    if (!allowed.has(origin)) throw new ApiError(403, "CROSS_ORIGIN_REJECTED");
    return;
  }
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") throw new ApiError(403, "CROSS_ORIGIN_REJECTED");
  if (!site) throw new ApiError(403, "ORIGIN_REQUIRED");
}

export function assertJson(req: Request): void {
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE");
}
