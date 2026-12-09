import { expect, test } from "@playwright/test";

/** Black-box security checks against a running deployment (no credentials needed). */

test("security headers are present", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).toMatch(/script-src[^;]*'nonce-/);
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("staff areas require authentication", async ({ page, request }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/staff\/login/);
  await page.goto("/kitchen/orders");
  await expect(page).toHaveURL(/\/staff\/login/);
  expect((await request.get("/api/kitchen/orders")).status()).toBe(401);
  expect((await request.post("/api/admin/refunds", { data: { paymentId: "00000000-0000-4000-8000-000000000000", amountCents: 100, reason: "test" }, headers: { origin: new URL(page.url()).origin } })).status()).toBe(401);
});

test("order API rejects cross-origin requests (CSRF)", async ({ request }) => {
  const res = await request.post("/api/orders", {
    data: { type: "TAKEAWAY", lines: [{ productSlug: "latte", quantity: 1 }] },
    headers: { origin: "https://evil.example", "idempotency-key": crypto.randomUUID() },
  });
  expect(res.status()).toBe(403);
});

test("order API rejects client-supplied prices (payment tampering)", async ({ request, baseURL }) => {
  const res = await request.post("/api/orders", {
    data: { type: "TAKEAWAY", totalCents: 1, lines: [{ productSlug: "latte", quantity: 1, unitPriceCents: 1 }] },
    headers: { origin: new URL(baseURL!).origin, "idempotency-key": crypto.randomUUID() },
  });
  expect([403, 422]).toContain(res.status()); // 403 if the Wi-Fi gate answers first, 422 otherwise
});

test("invalid table QR tokens are rejected without revealing anything", async ({ page }) => {
  await page.goto("/t/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  await expect(page).toHaveURL(/error=(invalid_table|too_many_attempts)/);
});

test("orders cannot be read without their access token (IDOR)", async ({ request }) => {
  expect((await request.get("/api/orders/00000000-0000-4000-8000-000000000000")).status()).toBe(404);
  expect((await request.get("/api/orders/not-a-uuid", { headers: { "x-order-token": "x".repeat(43) } })).status()).toBe(404);
});

test("webhook endpoint rejects unsigned and forged payloads", async ({ request }) => {
  expect((await request.post("/api/payments/webhook", { data: { type: "payment_intent.succeeded" } })).status()).toBe(400);
  expect((await request.post("/api/payments/webhook", { data: "{}", headers: { "stripe-signature": "t=1,v1=deadbeef" } })).status()).toBe(400);
});

test("cron endpoints require the cron secret", async ({ request }) => {
  expect((await request.get("/api/cron/expire-orders")).status()).toBe(401);
  expect((await request.get("/api/cron/retention", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});

test("health endpoint reports status without secrets", async ({ request }) => {
  const res = await request.get("/api/health");
  const body = await res.json();
  expect(body).toHaveProperty("database");
  expect(JSON.stringify(body)).not.toMatch(/sk_(live|test)_|whsec_|postgres(ql)?:\/\//);
});
