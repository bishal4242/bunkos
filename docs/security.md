# Security

Threat model: anonymous customers on a public network segment, staff with different privileges, an internet-facing payment webhook, and an attacker who may see printed QR codes.

## Controls

| Threat | Control | Where |
|---|---|---|
| Payment tampering | Client sends identifiers only; strict Zod schema rejects price/total/status/table fields; server prices from DB; webhook checks `amount_received` and currency against the stored amount | `features/menu/pricing.ts`, `lib/validation/schemas.ts`, `services/payment-service.ts` |
| Marking orders paid without paying | Only the signature-verified webhook transitions to PAID (`stripe` actor in the state machine) | `api/payments/webhook`, `features/orders/state-machine.ts` |
| Duplicate charges / orders | Idempotency-Key → unique order; Stripe idempotency keys from row ids; one Payment per order (unique) | `services/order-service.ts`, `payment-service.ts`, DB constraints |
| Webhook replay / duplicates | Stripe signature with 5-min tolerance; unique `stripeEventId` in the same transaction | `api/payments/webhook`, `PaymentEvent` |
| Unauthorized refunds | `refunds:create` (ADMIN/OWNER) + MFA; row lock; pending refunds count against balance; DB check `refunded ≤ amount`; audit log | `createRefund`, migration checks |
| IDOR on orders | 256-bit per-order access token (hash stored), constant-time compare, identical 404 for unknown id/wrong token | `authorizeCustomerOrder` |
| QR enumeration / abuse | 256-bit CSPRNG tokens, SHA-256 hash stored, shape check before DB, 5 invalid scans/10 min block, revocation + regeneration revoke sessions | `features/tables/qr-token.ts`, `services/table-service.ts`, `/t/[token]` |
| Arbitrary table ids | Table only from the signed, DB-checked table session | `resolveTableSession` |
| Network token replay / forgery | HMAC-signed, typed (`network` ≠ `table`), short-lived cookie; DB row revocable; assertion nonce unique | `lib/security/signed-token.ts`, `services/network-service.ts` |
| Bypassing Wi-Fi gate | Never IP/JS/URL/password based; fail closed when no adapter; dev provider refused in production runtime | `features/network/*` |
| Privilege escalation | Permission matrix; admins can only manage EMPLOYEE accounts; no self-role-change; at least one owner kept | `lib/auth/permissions.ts`, admin actions |
| Staff session theft | Supabase Auth (bcrypt, secure cookies), `getUser()` server validation, MFA (TOTP) for OWNER/ADMIN (AAL2 checked per request), revocation bans + signs out | `lib/auth/session.ts`, `mfa-gate.tsx` |
| CSRF | Same-origin `Origin`/`Sec-Fetch-Site` check + JSON-only on cookie-authenticated APIs; Server Actions origin check; SameSite=Lax cookies | `lib/security/request.ts` |
| XSS | React escaping; nonce-based CSP with `strict-dynamic`; no user HTML rendered (QR SVG is generated server-side by `qrcode`) | `middleware.ts`, `lib/security/csp.ts` |
| SQL injection | Prisma parameterised queries; raw SQL only via tagged templates; the one dynamic identifier is a whitelisted literal | services |
| Brute force / bots | PostgreSQL-backed rate limits (orders, QR, network, reads, privacy); Supabase Auth limits; Wi-Fi gate itself | `lib/security/rate-limit.ts` |
| CSV formula injection | Cells starting with `= + - @` prefixed | `features/analytics/csv.ts` |
| Secret exposure | `server-only` imports; env validated server-side; only `NEXT_PUBLIC_*` reach the browser; logs redact token/secret/email/card keys | `lib/env.ts`, `lib/logger.ts` |
| Clickjacking / sniffing | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, HSTS preload, Referrer-Policy, Permissions-Policy | `next.config.ts`, CSP |
| Direct DB access via Supabase APIs | RLS enabled and privileges revoked for `anon`/`authenticated` on all app tables | `supabase/realtime-policies.sql` |

## Card data
BUNA OS never receives card numbers or CVCs: Stripe Elements collects them in Stripe-hosted iframes (SAQ A scope). Do not log Stripe payloads; only a minimal summary is stored.

## Bot protection — what is and is not covered
Ordering requires being on the guest Wi-Fi (once the adapter exists), which is the main anti-abuse barrier. Rate limits cover API abuse. If abuse appears from outside, enable **Vercel Firewall / BotID** on `/api/orders` and `/t/*` (configuration in the Vercel dashboard; no code change required).

## Before go-live checklist
- [ ] `pnpm test`, `pnpm test:integration`, DB integrity SQL, and E2E security suite green on the release commit.
- [ ] All four signing secrets unique, ≥ 32 random chars, different per environment.
- [ ] Live Stripe keys only in Production; webhook endpoint with exactly the events in `api.md`.
- [ ] Supabase: Realtime "private only", `realtime-policies.sql` applied, MFA enabled, email confirmations on, leaked-password protection on.
- [ ] Owner and admins enrolled in TOTP.
- [ ] Router adapter implemented and tested on site (or ordering stays closed).
- [ ] VAT rates confirmed by the accountant; allergens verified for every published product.
