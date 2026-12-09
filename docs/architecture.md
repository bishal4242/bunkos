# Architecture

BUNA OS is one Next.js (App Router) application with three experiences that share a single PostgreSQL database.

```
                 ┌─────────────── Vercel (cdg1, HTTPS) ───────────────┐
 Customer phone ─┤  (customer)  /  /menu /cart /checkout /order/:id   │
 (guest Wi-Fi)   │  /t/:token  (QR)   /api/orders  /api/payments      │
                 │                                                    │──► Stripe (PaymentIntents, Apple/Google Pay)
 Kitchen tablet ─┤  (employee)  /kitchen/orders   /api/kitchen/*      │◄── Stripe webhooks → /api/payments/webhook
                 │                                                    │
 Manager laptop ─┤  (admin)     /admin/*  Server Actions /api/admin/* │──► Supabase Auth (staff, MFA)
                 │                                                    │──► Supabase Storage (product photos)
 Captive portal ─┤  /api/network/authorize  (router adapter)          │──► Supabase Realtime (kitchen signal)
                 │  Vercel Cron → /api/cron/*                         │
                 └──────────────────────┬─────────────────────────────┘
                                        │ Prisma (pooled) / migrations (direct)
                                 Supabase PostgreSQL  ← source of truth
```

## Layers

| Layer | Location | Rules |
|---|---|---|
| Domain (pure) | `src/features/**` | No framework, no I/O. Pricing, VAT, order and payment state machines, tokens, cart model, CSV. Unit-tested. |
| Services | `src/services/**` | Database + external calls. Transactions live here. Import `server-only`. |
| Infrastructure | `src/lib/**` | Env validation, Prisma client, auth/session, security helpers, Stripe client, logger, audit. |
| Delivery | `src/app/**` | Route handlers and Server Actions validate input (Zod), authorize, call services. Pages render. |
| UI | `src/components/**` | `ui/` design system, `customer/`, `employee/`, `admin/`. |

## Key decisions

- **The database is the source of truth.** Orders become `PAID` only inside the Stripe webhook transaction. Browser redirects never change state. Kitchen screens re-fetch from the API; Realtime is only a nudge.
- **Server-side pricing.** The client sends identifiers only (product slug, variant key, option keys, quantity). `priceLine()` rejects unknown, unpublished, unavailable or out-of-range selections and computes cents. The request schema is `.strict()`, so price/total/table/status fields are rejected.
- **Immutable snapshots.** Each `OrderItem` stores names, unit price, options, VAT rate and allergen snapshot. Triggers forbid changing prices/totals once an order is paid.
- **Idempotency everywhere.** `Idempotency-Key` → unique `Order.idempotencyKey`; Stripe calls use keys derived from our row ids; webhook events are deduplicated by a unique `stripeEventId` written in the same transaction as their effects.
- **Atomic counters.** Daily order numbers and takeaway collection numbers come from `DailyCounter` via `INSERT … ON CONFLICT DO UPDATE … RETURNING`, backed by unique constraints `(serviceDate, number)`.
- **No customer accounts.** Ownership of an order is proven by a 256-bit access token (HMAC of the client's idempotency key) whose hash is stored. Tokens live in the customer's browser storage, never in URLs.
- **Fail closed.** Guest Wi-Fi authentication is required by default; with no router adapter configured, order creation is refused. Paying for an already-created order and tracking it are never gated.

## Order lifecycle

```
PENDING_PAYMENT ──stripe: payment_intent.succeeded──► PAID ──► ACCEPTED ──► PREPARING ──► READY ──► COMPLETED
      │  └─ stripe: canceled / system: expired (cron) ─► CANCELLED / EXPIRED
      └─ payment_failed keeps PENDING_PAYMENT (customer may retry on the same PaymentIntent)
PAID…READY ──manager──► CANCELLED (+ refund of the remaining balance)
```
Rules: `src/features/orders/state-machine.ts`. Staff transitions use optimistic concurrency (`updateMany where status = expected`).

## Realtime

Server → Supabase Realtime REST broadcast on the private topic `kitchen` with `{kind, orderId, status}` only. RLS (`supabase/realtime-policies.sql`) lets only active employees subscribe. The board also polls every 15 s (5 s when Realtime is down) and on reconnect/visibility change.

## Internationalisation

Typed dictionaries (`src/i18n/messages/fr.ts` is the reference type; `en.ts` must match — enforced by a unit test). Locale from the `buna_locale` cookie, else `Accept-Language`, default French. Menu content is stored bilingually (`nameFr`/`nameEn`…). Currency and dates use `Intl` with `Europe/Paris`.
