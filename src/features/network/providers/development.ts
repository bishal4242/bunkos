import { randomToken } from "@/lib/security/crypto";
import type { NetworkAuthProvider } from "../provider";

/**
 * Local development only. Accepts every request so the ordering flow can be exercised
 * without hardware. `resolveNetworkProvider` refuses to return it when NODE_ENV is
 * "production" or when running on Vercel production, whatever the configuration says.
 */
export const developmentProvider: NetworkAuthProvider = {
  id: "development",
  isConfigured: () => true,
  verifyAssertion: async ({ now }) => ({ ok: true, nonce: `dev-${randomToken(16)}`, issuedAt: now }),
};
