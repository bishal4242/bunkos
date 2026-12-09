import { constantTimeEqual, hmacSha256 } from "./crypto";

/**
 * Compact HMAC-SHA256 signed tokens for httpOnly cookies:  base64url(payload).base64url(signature)
 * The `typ` claim prevents a token minted for one purpose (table session) being used for
 * another (network session). Expiry is enforced here; revocation is enforced by the caller
 * against the database row identified by `sid`.
 */

export type TokenType = "table" | "network";

export type TokenClaims = { v: 1; typ: TokenType; sid: string; exp: number; iat: number };

export type VerifyResult = { ok: true; claims: TokenClaims } | { ok: false; reason: "malformed" | "bad_signature" | "wrong_type" | "expired" };

const MIN_SECRET_LENGTH = 32;

function assertSecret(secret: string): void {
  if (!secret || secret.length < MIN_SECRET_LENGTH) throw new Error("Signing secret must be at least 32 characters");
}

export function signToken(secret: string, claims: Omit<TokenClaims, "v" | "iat">, now: number = Date.now()): string {
  assertSecret(secret);
  const full: TokenClaims = { v: 1, iat: Math.floor(now / 1000), ...claims };
  const payload = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const signature = hmacSha256(secret, `${full.typ}.${payload}`).toString("base64url");
  return `${payload}.${signature}`;
}

export function verifyToken(secret: string, token: string | undefined | null, expected: TokenType, now: number = Date.now()): VerifyResult {
  assertSecret(secret);
  if (!token || token.length > 2048) return { ok: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "malformed" };
  const [payload, signature] = parts as [string, string];

  let claims: TokenClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as TokenClaims;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (claims?.v !== 1 || typeof claims.sid !== "string" || typeof claims.exp !== "number" || typeof claims.typ !== "string") {
    return { ok: false, reason: "malformed" };
  }
  // The signature covers the *expected* type, so a token of another type never verifies.
  const expectedSig = hmacSha256(secret, `${expected}.${payload}`).toString("base64url");
  if (!constantTimeEqual(expectedSig, signature)) {
    return { ok: false, reason: claims.typ !== expected ? "wrong_type" : "bad_signature" };
  }
  if (claims.typ !== expected) return { ok: false, reason: "wrong_type" };
  if (claims.exp * 1000 <= now) return { ok: false, reason: "expired" };
  return { ok: true, claims };
}
