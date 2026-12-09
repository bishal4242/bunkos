/**
 * Pure decision for "may this browser create a new order?" with respect to guest Wi-Fi.
 * Only order *creation* is gated. Completing an already-created payment and following an
 * order are never gated, so a Wi-Fi drop during checkout cannot block an authorized payment.
 */

export type NetworkSessionState =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | { kind: "valid"; sessionId: string; expiresAt: Date };

export type NetworkGateDecision =
  | { allowed: true; networkSessionId: string | null }
  | { allowed: false; code: "NETWORK_AUTH_UNAVAILABLE" | "NETWORK_AUTH_REQUIRED" | "NETWORK_SESSION_INVALID" };

export function decideNetworkGate(input: {
  required: boolean;
  providerConfigured: boolean;
  session: NetworkSessionState;
}): NetworkGateDecision {
  if (!input.required) {
    return { allowed: true, networkSessionId: input.session.kind === "valid" ? input.session.sessionId : null };
  }
  if (input.session.kind === "valid") return { allowed: true, networkSessionId: input.session.sessionId };
  // Fail closed: no provider means nobody can prove they are on the guest network.
  if (!input.providerConfigured) return { allowed: false, code: "NETWORK_AUTH_UNAVAILABLE" };
  if (input.session.kind === "invalid") return { allowed: false, code: "NETWORK_SESSION_INVALID" };
  return { allowed: false, code: "NETWORK_AUTH_REQUIRED" };
}
