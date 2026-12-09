import { json, route } from "@/lib/http";
import { requireStaffApi } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { assertSameOrigin, ipHash } from "@/lib/security/request";
import { revokeAllNetworkSessions } from "@/services/network-service";

export const dynamic = "force-dynamic";

/** POST /api/admin/network/revoke — invalidate every active guest Wi-Fi ordering session. */
export const POST = route("admin.network.revoke", async (req: Request) => {
  assertSameOrigin(req);
  const staff = await requireStaffApi("network:revoke");
  const count = await revokeAllNetworkSessions();
  await audit({ actorUserId: staff.userId, action: "network.sessions_revoked", entityType: "NetworkSession", metadata: { count }, ipHash: ipHash(req.headers) });
  return json({ revoked: count });
});
