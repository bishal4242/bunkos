import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal in-memory replacement for next/headers' cookie store (one "browser").
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));

// A deterministic adapter so replay protection can be exercised (the real adapter is router-specific).
let nextNonce = "nonce-1";
vi.mock("@/features/network/resolve-provider", () => ({
  resolveNetworkProvider: () => ({
    id: "test-router",
    isConfigured: () => true,
    verifyAssertion: async ({ query, now }: { query: URLSearchParams; now: Date }) =>
      query.get("sig") === "valid" ? { ok: true, nonce: nextNonce, deviceRef: "aa:bb:cc", issuedAt: now } : { ok: false, reason: "invalid_signature" },
  }),
}));

const { prisma } = await import("@/lib/database/prisma");
const { regenerateTableQr, resolveTableSession, startTableSession, revokeTableQr } = await import("@/services/table-service");
const { authorizeNetworkSession, checkOrderingNetwork, readNetworkSession, revokeAllNetworkSessions } = await import("@/services/network-service");
const { resetDatabase, seedStaff } = await import("../helpers/db");

describe("table QR codes", () => {
  beforeEach(async () => {
    jar.clear();
    await resetDatabase();
  });

  it("a valid scan creates a verified table session; the token itself is never stored", async () => {
    const admin = await seedStaff("ADMIN");
    const table = await prisma.coffeeTable.create({ data: { number: 4 } });
    const { token } = await regenerateTableQr(table.id, admin.userId, null);
    expect(await prisma.qRToken.count({ where: { tokenHash: token } })).toBe(0);
    const session = await startTableSession(token);
    expect(session?.tableNumber).toBe(4);
    expect((await resolveTableSession())?.tableId).toBe(table.id);
  });

  it("rejects unknown, malformed and revoked tokens", async () => {
    const admin = await seedStaff("ADMIN");
    const table = await prisma.coffeeTable.create({ data: { number: 5 } });
    expect(await startTableSession("x".repeat(43))).toBeNull();
    expect(await startTableSession("../../etc")).toBeNull();
    const { token } = await regenerateTableQr(table.id, admin.userId, null);
    await revokeTableQr(table.id, admin.userId, null);
    expect(await startTableSession(token)).toBeNull();
  });

  it("regenerating a QR revokes the old code and every session opened with it", async () => {
    const admin = await seedStaff("ADMIN");
    const table = await prisma.coffeeTable.create({ data: { number: 6 } });
    const first = await regenerateTableQr(table.id, admin.userId, null);
    await startTableSession(first.token);
    expect(await resolveTableSession()).not.toBeNull();
    await regenerateTableQr(table.id, admin.userId, null);
    expect(await resolveTableSession()).toBeNull();
    expect(await startTableSession(first.token)).toBeNull();
    expect(await prisma.qRToken.count({ where: { tableId: table.id, revokedAt: null } })).toBe(1);
  });

  it("a disabled table cannot be ordered from", async () => {
    const admin = await seedStaff("ADMIN");
    const table = await prisma.coffeeTable.create({ data: { number: 8 } });
    const { token } = await regenerateTableQr(table.id, admin.userId, null);
    await startTableSession(token);
    await prisma.coffeeTable.update({ where: { id: table.id }, data: { status: "DISABLED" } });
    expect(await resolveTableSession()).toBeNull();
  });

  it("a forged table cookie is rejected", async () => {
    jar.set("buna_table", "eyJ2IjoxLCJ0eXAiOiJ0YWJsZSIsInNpZCI6IngiLCJleHAiOjk5OTk5OTk5OTl9.forged");
    expect(await resolveTableSession()).toBeNull();
  });
});

describe("guest Wi-Fi sessions", () => {
  beforeEach(async () => {
    jar.clear();
    nextNonce = `nonce-${Math.random()}`;
    await resetDatabase();
  });

  const assertion = (sig: string) => ({ query: new URLSearchParams({ sig }), headers: new Headers(), now: new Date() });

  it("issues a session after a verified assertion and lets the customer order", async () => {
    expect(await authorizeNetworkSession(assertion("valid"))).toMatchObject({ ok: true });
    expect((await readNetworkSession()).kind).toBe("valid");
    expect(await checkOrderingNetwork(true)).toMatchObject({ allowed: true });
  });

  it("rejects an invalid assertion", async () => {
    expect(await authorizeNetworkSession(assertion("forged"))).toEqual({ ok: false, reason: "invalid_signature" });
    expect(await checkOrderingNetwork(true)).toEqual({ allowed: false, code: "NETWORK_AUTH_REQUIRED" });
  });

  it("rejects a replayed assertion (same nonce)", async () => {
    expect(await authorizeNetworkSession(assertion("valid"))).toMatchObject({ ok: true });
    jar.clear();
    expect(await authorizeNetworkSession(assertion("valid"))).toEqual({ ok: false, reason: "replayed" });
  });

  it("revocation takes effect immediately", async () => {
    await authorizeNetworkSession(assertion("valid"));
    await revokeAllNetworkSessions();
    expect(await readNetworkSession()).toEqual({ kind: "invalid", reason: "revoked" });
    expect(await checkOrderingNetwork(true)).toEqual({ allowed: false, code: "NETWORK_SESSION_INVALID" });
  });

  it("expired sessions are refused", async () => {
    await authorizeNetworkSession(assertion("valid"));
    await prisma.networkSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await readNetworkSession()).kind).toBe("invalid");
  });

  it("only a keyed hash of the device reference is stored", async () => {
    await authorizeNetworkSession(assertion("valid"));
    const row = await prisma.networkSession.findFirstOrThrow();
    expect(row.deviceRefHash).not.toContain("aa:bb:cc");
  });
});
