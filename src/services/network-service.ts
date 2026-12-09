import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import { pseudonymize, sha256Hex } from "@/lib/security/crypto";
import { COOKIE, readCookie, setSessionCookie } from "@/lib/security/cookies";
import { signToken, verifyToken } from "@/lib/security/signed-token";
import { decideNetworkGate, type NetworkGateDecision, type NetworkSessionState } from "@/features/network/gate";
import { isAssertionFresh, type AssertionInput } from "@/features/network/provider";
import { resolveNetworkProvider } from "@/features/network/resolve-provider";

export function currentNetworkProvider() {
  return resolveNetworkProvider(env().NETWORK_AUTH_PROVIDER, { nodeEnv: process.env.NODE_ENV, vercelEnv: process.env.VERCEL_ENV });
}

export type AuthorizeResult = { ok: true; expiresAt: Date } | { ok: false; reason: string };

/**
 * Called when the captive portal hands the device over to BUNA OS after authenticating it.
 *  1. The provider adapter verifies the portal's assertion (signature / controller API).
 *  2. The assertion nonce is stored hashed under a UNIQUE constraint → replays are rejected.
 *  3. A short-lived signed session cookie is issued; its database row can be revoked.
 */
export async function authorizeNetworkSession(input: AssertionInput): Promise<AuthorizeResult> {
  const provider = currentNetworkProvider();
  if (!provider.isConfigured()) return { ok: false, reason: "provider_not_configured" };

  const result = await provider.verifyAssertion(input);
  if (!result.ok) return { ok: false, reason: result.reason };
  if (!isAssertionFresh(result.issuedAt, input.now)) return { ok: false, reason: "expired" };

  const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } });
  const minutes = settings?.networkSessionMin ?? 120;
  const expiresAt = new Date(input.now.getTime() + minutes * 60_000);

  try {
    const session = await prisma.networkSession.create({
      data: {
        provider: provider.id,
        assertionNonceHash: sha256Hex(`net-nonce:${provider.id}:${result.nonce}`),
        deviceRefHash: result.deviceRef ? pseudonymize(env().PSEUDONYM_SECRET, `device:${result.deviceRef}`) : null,
        expiresAt,
      },
    });
    const token = signToken(env().NETWORK_SESSION_SECRET, { typ: "network", sid: session.id, exp: Math.floor(expiresAt.getTime() / 1000) }, input.now.getTime());
    await setSessionCookie(COOKIE.network, token, minutes * 60);
    return { ok: true, expiresAt };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      log.warn("network_assertion_replay", { provider: provider.id });
      return { ok: false, reason: "replayed" };
    }
    throw error;
  }
}

export async function readNetworkSession(now = new Date()): Promise<NetworkSessionState> {
  const raw = await readCookie(COOKIE.network);
  if (!raw) return { kind: "none" };
  const verified = verifyToken(env().NETWORK_SESSION_SECRET, raw, "network", now.getTime());
  if (!verified.ok) return { kind: "invalid", reason: verified.reason };
  const row = await prisma.networkSession.findUnique({ where: { id: verified.claims.sid } });
  if (!row) return { kind: "invalid", reason: "unknown" };
  if (row.revokedAt) return { kind: "invalid", reason: "revoked" };
  if (row.expiresAt <= now) return { kind: "invalid", reason: "expired" };
  return { kind: "valid", sessionId: row.id, expiresAt: row.expiresAt };
}

/** Gate for creating new orders only (never for paying or tracking an existing order). */
export async function checkOrderingNetwork(requireNetworkAuth: boolean, now = new Date()): Promise<NetworkGateDecision> {
  const session = await readNetworkSession(now);
  const decision = decideNetworkGate({ required: requireNetworkAuth, providerConfigured: currentNetworkProvider().isConfigured(), session });
  if (decision.allowed && decision.networkSessionId) {
    await prisma.networkSession.update({ where: { id: decision.networkSessionId }, data: { lastUsedAt: now } });
  }
  return decision;
}

export async function revokeAllNetworkSessions(): Promise<number> {
  const res = await prisma.networkSession.updateMany({ where: { revokedAt: null, expiresAt: { gt: new Date() } }, data: { revokedAt: new Date() } });
  return res.count;
}
