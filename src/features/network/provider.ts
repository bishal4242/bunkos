/**
 * Guest Wi-Fi authentication — provider abstraction.
 *
 * The router / captive portal used by BUNA is not yet identified, so no vendor
 * integration is implemented. A provider adapter must:
 *   1. Receive the assertion the captive portal sends after authenticating a device
 *      (signed redirect parameters, a RADIUS/API callback, a JWT…).
 *   2. Verify it cryptographically or by calling the controller's API server-side.
 *   3. Return a unique, single-use nonce for that assertion (replay protection).
 *
 * BUNA OS then issues its own short-lived signed session (see network-session service).
 * See docs/router-integration.md for the exact requirements a router must meet.
 */

export type AssertionInput = {
  /** Query parameters of the request the captive portal redirected the device to. */
  query: URLSearchParams;
  headers: Headers;
  /** Parsed body for POST callbacks, if the portal uses them. */
  body?: unknown;
  now: Date;
};

export type VerifiedAssertion = {
  ok: true;
  /** Unique per authentication event; stored hashed and rejected if seen again. */
  nonce: string;
  /** Opaque device reference from the controller (e.g. client MAC); stored only as a keyed hash. */
  deviceRef?: string;
  /** When the portal authenticated the device; assertions older than the max age are refused. */
  issuedAt: Date;
};

export type RejectedAssertion = {
  ok: false;
  reason: "provider_not_configured" | "invalid_signature" | "expired" | "malformed" | "denied";
};

export interface NetworkAuthProvider {
  readonly id: string;
  /** False when the provider cannot verify anything (missing hardware / credentials). */
  isConfigured(): boolean;
  verifyAssertion(input: AssertionInput): Promise<VerifiedAssertion | RejectedAssertion>;
}

export const ASSERTION_MAX_AGE_MS = 5 * 60 * 1000;

export function isAssertionFresh(issuedAt: Date, now: Date): boolean {
  const age = now.getTime() - issuedAt.getTime();
  // Allow 30 s of clock skew into the future.
  return age <= ASSERTION_MAX_AGE_MS && age >= -30_000;
}
