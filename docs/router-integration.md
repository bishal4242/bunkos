# Guest Wi-Fi integration (router / captive portal)

**Status: not implemented — hardware unknown.** BUNA OS ships with the provider abstraction and the session machinery. Until a real adapter exists, `NETWORK_AUTH_PROVIDER=unconfigured` makes ordering **fail closed** whenever "Exiger le Wi-Fi invités" is on (default). No vendor integration has been guessed.

## Why not IP addresses?
Customer devices behind the café's NAT share one public IP with anyone else on that line, mobile data can change it, and IPv6 privacy addresses rotate. An IP check proves nothing about being on the guest SSID. The router must cryptographically vouch for the device.

## Required flow

```
Phone joins "BUNA Guest" ─► captive portal (router/controller) authenticates the device
      │                     (click-through, voucher or social login — BUNA's choice)
      ▼
Portal redirects the browser to  https://<app>/api/network/authorize?<signed assertion>
      │       (or calls it server-to-server with POST)
      ▼
Adapter.verifyAssertion()  — signature or controller API call, freshness (≤ 5 min), unique nonce
      ▼
BUNA OS stores hash(nonce) [UNIQUE] → NetworkSession row → signed httpOnly cookie (default 120 min)
      ▼
POST /api/orders checks: cookie signature + type + expiry, row not revoked/expired
```

## What the router/controller must support (purchase criteria)

1. **External captive portal / redirect URL** configurable to an HTTPS URL on BUNA's domain, *or* a controller API reachable from the internet (HTTPS) to confirm an authorised client.
2. **Authenticity**: either (a) an HMAC/JWT-signed redirect with a shared secret, including a timestamp and a unique id/nonce, or (b) a server-side API to verify "client X is authorised on guest network Y" using an API key.
3. **Walled garden** (pre-auth allow-list) for: the BUNA OS domain, `js.stripe.com`, `api.stripe.com`, `*.stripe.com`, `pay.google.com`, Apple Pay domains, the Supabase project domain. Customers must be able to finish paying.
4. **Client isolation** on the guest SSID (customers cannot reach each other or staff devices).
5. A separate staff SSID/VLAN for the kitchen tablet and payment terminal.

Commonly used families that offer (1)–(5) include UniFi (external portal + controller API), TP-Link Omada (external portal), Meraki (splash page with signed params / API), and dedicated hotspot services. **Pick the hardware first; then write the matching adapter.**

## Writing the adapter (≈ 1 file + tests)

1. Create `src/features/network/providers/<vendor>.ts` implementing `NetworkAuthProvider` (`src/features/network/provider.ts`):
   - `isConfigured()` → true only when all its env vars are present.
   - `verifyAssertion({ query, headers, body, now })` → verify signature or call the controller API; return `{ ok: true, nonce, deviceRef?, issuedAt }` or `{ ok: false, reason }`.
   - Never trust anything unsigned; reject assertions older than `ASSERTION_MAX_AGE_MS`.
2. Register it in `ADAPTERS` in `src/features/network/resolve-provider.ts`.
3. Add its env vars to `src/lib/env.ts` and `.env.example`.
4. Tests: valid assertion, bad signature, stale timestamp, replayed nonce (see `tests/integration/qr-and-network.test.ts` for the pattern).
5. On site: join the guest SSID with an iPhone and an Android phone, place an order, then leave the network and confirm new orders are refused while the existing order can still be paid and tracked.

## Operations
- Admin → Paramètres → "Révoquer toutes les sessions Wi-Fi" invalidates every ordering session immediately.
- Session length: Admin → Paramètres → "Durée session Wi-Fi".
- To open ordering *without* the Wi-Fi gate (e.g. during a hardware outage) the owner can untick "Exiger le Wi-Fi invités"; this is audited. Do so knowingly: anyone with the URL could then order.
