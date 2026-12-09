import { randomToken, sha256Hex } from "@/lib/security/crypto";

/**
 * Table QR tokens.
 *  - 256 bits from the OS CSPRNG → not guessable, not enumerable.
 *  - Only the SHA-256 hash is stored. A database leak does not reveal printable codes.
 *  - The URL path carries the token: https://<app>/t/<token>
 */

export const QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateQrToken(): { token: string; hash: string; hint: string } {
  const token = randomToken(32);
  return { token, hash: hashQrToken(token), hint: token.slice(0, 6) };
}

export function hashQrToken(token: string): string {
  return sha256Hex(`qr:v1:${token}`);
}

/** Cheap shape check before any database lookup (rejects junk and oversized input). */
export function isWellFormedQrToken(token: string): boolean {
  return QR_TOKEN_PATTERN.test(token);
}

export function qrUrl(appUrl: string, token: string): string {
  return new URL(`/t/${token}`, appUrl).toString();
}
