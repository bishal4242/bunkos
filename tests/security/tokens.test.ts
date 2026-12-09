import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "@/lib/security/signed-token";
import { generateQrToken, hashQrToken, isWellFormedQrToken } from "@/features/tables/qr-token";
import { decideNetworkGate } from "@/features/network/gate";
import { resolveNetworkProvider } from "@/features/network/resolve-provider";
import { isAssertionFresh } from "@/features/network/provider";

const SECRET = "test-secret-test-secret-test-secret-0123";
const OTHER = "another-secret-another-secret-another-99";

describe("signed session tokens", () => {
  const now = Date.UTC(2026, 11, 9, 10);
  const token = signToken(SECRET, { typ: "network", sid: "s1", exp: now / 1000 + 600 }, now);

  it("verifies a valid token", () => {
    const r = verifyToken(SECRET, token, "network", now + 1000);
    expect(r.ok && r.claims.sid).toBe("s1");
  });

  it("rejects expired sessions", () => {
    expect(verifyToken(SECRET, token, "network", now + 601_000)).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a token signed with another key", () => {
    const forged = signToken(OTHER, { typ: "network", sid: "s1", exp: now / 1000 + 600 }, now);
    expect(verifyToken(SECRET, forged, "network", now).ok).toBe(false);
  });

  it("rejects a tampered payload (e.g. swapping the session id or extending expiry)", () => {
    const [payload, sig] = token.split(".") as [string, string];
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    claims.exp += 86_400;
    const tampered = `${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;
    expect(verifyToken(SECRET, tampered, "network", now)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a table token used as a network token (type confusion)", () => {
    const tableToken = signToken(SECRET, { typ: "table", sid: "t1", exp: now / 1000 + 600 }, now);
    expect(verifyToken(SECRET, tableToken, "network", now).ok).toBe(false);
  });

  it("rejects malformed and oversized input", () => {
    for (const bad of ["", "abc", "a.b.c", "x".repeat(5000), "%%%.%%%", null, undefined]) {
      expect(verifyToken(SECRET, bad, "network", now).ok).toBe(false);
    }
  });

  it("refuses weak secrets", () => {
    expect(() => signToken("short", { typ: "table", sid: "x", exp: 1 })).toThrow();
  });
});

describe("table QR tokens", () => {
  it("are 256-bit, unique, and stored only as hashes", () => {
    const a = generateQrToken();
    const b = generateQrToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token).toHaveLength(43);
    expect(a.hash).toBe(hashQrToken(a.token));
    expect(a.hash).not.toContain(a.token);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects enumeration-style tokens before hitting the database", () => {
    expect(isWellFormedQrToken(generateQrToken().token)).toBe(true);
    for (const bad of ["1", "table-1", "../../etc/passwd", "a".repeat(44), "a".repeat(42), "<script>alert(1)</script>"]) {
      expect(isWellFormedQrToken(bad)).toBe(false);
    }
  });
});

describe("guest Wi-Fi gate", () => {
  it("fails closed in production when no router adapter is configured", () => {
    expect(decideNetworkGate({ required: true, providerConfigured: false, session: { kind: "none" } })).toEqual({
      allowed: false,
      code: "NETWORK_AUTH_UNAVAILABLE",
    });
  });

  it("requires a valid session when configured", () => {
    expect(decideNetworkGate({ required: true, providerConfigured: true, session: { kind: "none" } })).toEqual({ allowed: false, code: "NETWORK_AUTH_REQUIRED" });
    expect(decideNetworkGate({ required: true, providerConfigured: true, session: { kind: "invalid", reason: "revoked" } })).toEqual({
      allowed: false,
      code: "NETWORK_SESSION_INVALID",
    });
    expect(
      decideNetworkGate({ required: true, providerConfigured: true, session: { kind: "valid", sessionId: "n1", expiresAt: new Date() } }),
    ).toEqual({ allowed: true, networkSessionId: "n1" });
  });

  it("never returns the permissive development provider in production", () => {
    expect(resolveNetworkProvider("development", { nodeEnv: "production", vercelEnv: undefined }).id).toBe("unconfigured");
    expect(resolveNetworkProvider("development", { nodeEnv: "development", vercelEnv: "production" }).id).toBe("unconfigured");
    expect(resolveNetworkProvider("development", { nodeEnv: "development", vercelEnv: undefined }).id).toBe("development");
    expect(resolveNetworkProvider("some-unknown-router", { nodeEnv: "development", vercelEnv: undefined }).id).toBe("unconfigured");
  });

  it("refuses stale captive-portal assertions", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(isAssertionFresh(new Date("2026-12-09T09:58:00Z"), now)).toBe(true);
    expect(isAssertionFresh(new Date("2026-12-09T09:50:00Z"), now)).toBe(false);
    expect(isAssertionFresh(new Date("2026-12-09T10:05:00Z"), now)).toBe(false);
  });
});
