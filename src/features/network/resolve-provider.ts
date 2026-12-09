import type { NetworkAuthProvider } from "./provider";
import { developmentProvider } from "./providers/development";
import { unconfiguredProvider } from "./providers/unconfigured";

/**
 * Registry of adapters. When BUNA's router is identified, add its adapter here
 * (e.g. `unifi`, `omada`, `meraki`) — see docs/router-integration.md.
 */
const ADAPTERS: Record<string, NetworkAuthProvider> = {
  unconfigured: unconfiguredProvider,
};

export type RuntimeEnvironment = { nodeEnv: string | undefined; vercelEnv: string | undefined };

export function isProductionRuntime(env: RuntimeEnvironment): boolean {
  return env.nodeEnv === "production" || env.vercelEnv === "production";
}

export function resolveNetworkProvider(providerId: string | undefined, env: RuntimeEnvironment): NetworkAuthProvider {
  const id = (providerId ?? "unconfigured").trim().toLowerCase();
  if (id === "development") {
    // Never allow the permissive provider in a production runtime: fail closed instead.
    return isProductionRuntime(env) ? unconfiguredProvider : developmentProvider;
  }
  return ADAPTERS[id] ?? unconfiguredProvider;
}
