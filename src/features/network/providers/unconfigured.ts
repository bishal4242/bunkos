import type { NetworkAuthProvider } from "../provider";

/**
 * Default provider until BUNA's router is identified. It verifies nothing and therefore
 * always rejects, so ordering fails closed whenever network authentication is required.
 */
export const unconfiguredProvider: NetworkAuthProvider = {
  id: "unconfigured",
  isConfigured: () => false,
  verifyAssertion: async () => ({ ok: false, reason: "provider_not_configured" }),
};
