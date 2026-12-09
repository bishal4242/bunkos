# API

All responses are JSON with `Cache-Control: no-store` unless stated. Errors: `{ "error": "CODE", ...details }`. State-changing customer and staff endpoints require a same-origin `Origin` header and `Content-Type: application/json`.

## Public / customer

| Method & path | Auth | Description |
|---|---|---|
| `GET /api/menu` | — | Published categories and products, plus `shopOpen`, `kitchenOpen`, `acceptOrders`. |
| `GET /t/:token` | — | Table QR target. Validates the token, sets a signed `buna_table` session cookie, redirects to `/menu?table=N`. Invalid → `/?error=invalid_table`. 5 invalid tokens / 10 min → blocked. |
| `GET /api/tables/session` | table cookie | `{ tableNumber, expiresAt }` or `{ tableNumber: null }`. |
| `GET /api/network` | — | `{ required, providerConfigured, authorized, expiresAt }`. |
| `GET|POST /api/network/authorize` | router assertion | Captive-portal hand-off (adapter-specific). Sets `buna_net` session cookie. Fails closed with no adapter. |
| `POST /api/orders` | Wi-Fi session (+ table session for dine-in) | Headers: `Idempotency-Key: <uuid>`. Body: `{ type: "DINE_IN"\|"TAKEAWAY", lines: [{ productSlug, variantKey?, options?: {groupKey: [valueKey]}, quantity }], locale?, customerNote? }`. Returns `201 { orderId, orderNumber, accessToken, totalCents, clientSecret, paymentUnavailable, duplicate }` (`200` for a duplicate key). |
| `GET /api/orders/:id` | `X-Order-Token` | Customer order view (status, items, collection number, ETA). 404 for unknown id **or** wrong token. |
| `POST /api/payments` | `X-Order-Token` | `{ orderId }` → `{ clientSecret, amountCents }` for an unpaid order (retry after outage/reload). Not Wi-Fi gated. |
| `POST /api/payments/webhook` | Stripe signature | Stripe events. Only path that marks orders paid. |
| `POST /api/privacy` | — | GDPR request `{ type: "ACCESS"\|"DELETION", contactEmail, details? }`. |
| `GET /api/health` | — | `{ status, database, networkAuth, stripeMode, environment, commit }`. |
| `GET /.well-known/apple-developer-merchantid-domain-association` | — | Apple Pay domain file (from env). |

### Error codes (orders)
`IDEMPOTENCY_KEY_REQUIRED`, `VALIDATION_FAILED` (422), `RATE_LIMITED` (429), `ORDERING_CLOSED`, `KITCHEN_CLOSED`, `TAKEAWAY_DISABLED`, `DINE_IN_DISABLED`, `NETWORK_AUTH_UNAVAILABLE`, `NETWORK_AUTH_REQUIRED`, `NETWORK_SESSION_INVALID`, `TABLE_SESSION_REQUIRED` (403), pricing errors (409): `PRODUCT_NOT_FOUND`, `PRODUCT_UNAVAILABLE`, `VARIANT_REQUIRED`, `UNKNOWN_OPTION`, `OPTION_REQUIRED`, `TOO_MANY_OPTION_VALUES`, …, `AMOUNT_TOO_SMALL`, `PAYMENT_PROVIDER_UNAVAILABLE` (503).

### Stripe events handled
`payment_intent.succeeded | processing | payment_failed | canceled | requires_action`, `refund.created | refund.updated | refund.failed`, `charge.dispute.created`. Configure exactly these on the webhook endpoint.

## Staff (Supabase session; ADMIN/OWNER also need MFA/AAL2)

| Method & path | Permission | Description |
|---|---|---|
| `GET /api/kitchen/orders` | `kitchen:view` | Active paid orders + last 3 h of completed. |
| `PATCH /api/kitchen/orders/:id` | `orders:advance` | `{ to: "ACCEPTED"\|"PREPARING"\|"READY"\|"COMPLETED" }`. 409 on invalid or concurrent transition. |
| `POST /api/kitchen/items/:id/unavailable` | `orders:report_unavailable` | Flags order, disables the product. |
| `POST /api/admin/orders/:id/cancel` | `orders:cancel` (+`refunds:create`) | `{ reason, refund: true }` cancels and refunds the remaining balance. |
| `POST /api/admin/refunds` | `refunds:create` | `{ paymentId, amountCents, reason }` partial/full refund. 409 `REFUND_EXCEEDS_BALANCE`. |
| `POST /api/admin/refunds/:id/retry` | `refunds:create` | Re-send a PENDING refund with the same idempotency key. |
| `POST /api/admin/payments/:id/reconcile` | `payments:view` | Pull PaymentIntent + refunds from Stripe and apply them. |
| `POST/DELETE /api/admin/tables/:id/qr` | `tables:manage` | Generate (returns SVG + PNG once) / revoke a table QR. |
| `POST /api/admin/network/revoke` | `network:revoke` | Revoke all Wi-Fi ordering sessions. |
| `GET /api/admin/reports/export?report=orders\|revenue\|products\|payments&days=N` | `reports:view` | CSV (UTF-8 BOM, formula-injection safe). Audited. |

Admin pages use Server Actions (`src/app/(admin)/admin/actions.ts`) with the same permission checks.

## Cron (Vercel, `Authorization: Bearer $CRON_SECRET`)
- `GET /api/cron/expire-orders` daily at 04:00 UTC (Vercel Hobby allows only daily crons; on Pro you can set `*/10 * * * *`) — cancels abandoned PaymentIntents, expires orders.
- `GET /api/cron/retention` daily — GDPR retention, rate-limit housekeeping.
