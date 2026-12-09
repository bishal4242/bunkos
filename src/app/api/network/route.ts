import { json, route } from "@/lib/http";
import { currentNetworkProvider, readNetworkSession } from "@/services/network-service";
import { getSettings } from "@/services/settings-service";

export const dynamic = "force-dynamic";

/** GET /api/network — is this browser authorized to order (guest Wi-Fi session)? */
export const GET = route("network.status", async () => {
  const [settings, session] = await Promise.all([getSettings(), readNetworkSession()]);
  const provider = currentNetworkProvider();
  return json({
    required: settings.requireNetworkAuth,
    providerConfigured: provider.isConfigured(),
    authorized: !settings.requireNetworkAuth || session.kind === "valid",
    expiresAt: session.kind === "valid" ? session.expiresAt.toISOString() : null,
  });
});
