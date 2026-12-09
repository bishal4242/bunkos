# BUNA OS

Ordering and operations system for **BUNA Coffee Shop** — 12 boulevard des Batignolles, 75017 Paris.
Customers on the guest Wi-Fi scan their table's QR code (or choose takeaway), order and pay from their phone; one employee runs the kitchen board; managers run the business from the admin.

Next.js 15 (App Router) · TypeScript strict · Tailwind CSS 4 · Prisma 6 / PostgreSQL (Supabase) · Supabase Auth (MFA), Storage, Realtime · Stripe (cards, Apple Pay, Google Pay) · Vitest · Playwright · Sentry · Vercel.

## Status — read this first

| Area | State |
|---|---|
| Customer app (menu, customisation, cart, checkout, tracking, history, FR/EN) | Implemented |
| Real BUNA menu | **70 products / 10 categories imported from buna-cs.fr** with exact prices and published compositions. All are `PENDING_APPROVAL` — nothing shows to customers until a manager publishes it. Allergens, plant-milk types, syrup flavours, VAT rate and option applicability are **not published on the site** and are flagged for review, not invented. No photos imported (upload BUNA-owned photos in the admin). |
| Dine-in QR (hashed tokens, revocation, sessions) | Implemented |
| Takeaway with unique collection numbers | Implemented (atomic counter + unique constraint; 400/400 under 16-way concurrency) |
| Stripe PaymentIntents, webhooks, refunds, reconciliation, expiry | Implemented up to the credential boundary. Needs Stripe keys + webhook endpoint. |
| Apple Pay / Google Pay | Wired (Express Checkout Element + domain association route). **Not verified** — requires domain registration and a test on a real iPhone/Android device. |
| Guest Wi-Fi authentication | Provider abstraction, signed sessions, replay protection, revocation, fail-closed. **No router adapter** — hardware unknown. Ordering stays closed in production until an adapter is written (see `docs/router-integration.md`) or the owner explicitly disables the requirement. |
| Kitchen dashboard (realtime + polling, sound, timers, filters, unavailable items) | Implemented |
| Admin (menu approval, products, allergens, photos, categories, stock, tables, QR codes, orders, refunds, payments, reports + CSV, team & roles, settings, hours, GDPR requests, audit log) | Implemented |
| Tests | 83 unit/security tests **passing**; 22 DB integrity checks **passing on PostgreSQL 16**; integration (Prisma + Stripe test mode) and E2E (Playwright) suites written — **not yet run** (see below). |

**Not production-ready yet.** Remaining before go-live: install and run the full test/type/lint/build pipeline; configure Supabase, Stripe and Vercel; implement and test the router adapter; verify Apple Pay/Google Pay on devices; management review of menu data, allergens and VAT; legal review of the privacy notice.

### What was verified while building
The build sandbox had no access to the npm registry, so Next.js, Prisma, Stripe and Vitest could not be installed there. Verified: unit + security tests (via a Vitest-compatible runner), strict TypeScript on all framework-free modules, both migrations and all DB constraints/triggers on real PostgreSQL 16, counter concurrency, full menu seed, analytics SQL, Realtime RLS policies, syntax and import resolution for all source files. **Your first commands should be** `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` — fix anything they report before deploying.

## Easiest deploy (Vercel + Supabase, no keys to copy)

1. Import the GitHub repo in Vercel.
2. Vercel → your project → **Storage → Create Database → Supabase** → connect it to the project (Production + Preview). This sets all database and Supabase variables automatically.
3. Vercel → **Settings → Environment Variables**, add only: `OWNER_EMAIL`, `OWNER_NAME`, `OWNER_PASSWORD` (12+ characters).
4. **Redeploy.** The build applies migrations, Realtime policies, seeds the BUNA menu, creates the owner and the photo bucket.
5. Open `/staff/login`, enrol an authenticator app, publish products in **Admin → Validation du menu**.

Signing secrets are derived from Supabase's JWT secret unless you set them yourself. Payments stay off ("paiement indisponible") until you add `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `STRIPE_WEBHOOK_SECRET`. On a production deployment, ordering also needs the Wi-Fi gate: until a router adapter exists, untick **Exiger le Wi-Fi invités** in Admin → Paramètres to test ordering. Vercel only sends the cron header when `CRON_SECRET` is set explicitly.

## Quick start (local)

```bash
cp .env.example .env.local        # fill Supabase, Stripe test keys, 4 random secrets
pnpm install
pnpm db:migrate:deploy            # or db:migrate:dev
pnpm db:seed                      # roles, allergens, hours, BUNA menu (pending approval)
OWNER_EMAIL=you@buna-cs.fr OWNER_NAME="Vous" pnpm owner:bootstrap
stripe listen --forward-to localhost:3000/api/payments/webhook   # copy whsec_ to .env.local
NETWORK_AUTH_PROVIDER=development pnpm dev
```
Then: sign in at `/staff/login` (TOTP enrolment for owners/admins) → **Admin → Validation du menu** → publish products → **Tables** → create tables → **QR codes** → generate → scan with a phone.

## Scripts
| | |
|---|---|
| `pnpm dev / build / start` | Next.js |
| `pnpm typecheck` · `pnpm lint` | TypeScript strict · ESLint |
| `pnpm test` | unit + security tests |
| `pnpm test:integration` | needs `TEST_DATABASE_URL` (+ `STRIPE_TEST_SECRET_KEY`) |
| `pnpm test:e2e` | Playwright; `E2E_BASE_URL` to target a deployment |
| `pnpm db:migrate:dev / db:migrate:deploy / db:drift / db:seed` | Prisma |
| `pnpm menu:import` | add missing website products (pending approval) |
| `pnpm owner:bootstrap` | invite the first owner |

## Structure
```
src/app/(customer)   /, /menu, /product/[slug], /cart, /checkout, /order/[id], /order/history, /privacy
src/app/(employee)   /kitchen/orders, /kitchen/orders/[id]
src/app/(admin)      /admin/* (+ actions.ts Server Actions)
src/app/(staff)      /staff/login, /staff/mfa
src/app/api          menu, orders, payments(+webhook), tables, network, kitchen, admin, cron, health, privacy
src/app/t/[token]    table QR entry point
src/features         pure domain logic (pricing, tax, state machines, tokens, cart, csv)
src/services         database + Stripe + Supabase services (transactions)
src/lib              env, prisma, auth, security, payments, realtime, logger, audit
src/components       ui/, customer/, employee/, admin/
src/i18n             fr (default), en
prisma/              schema, migrations, seed, data/buna-menu.ts (sourced menu)
supabase/            Realtime + RLS policies
tests/               unit/, security/, integration/ (+ sql/), e2e/
docs/                architecture, database, api, security, deployment, operations, router-integration, testing
```

## Documentation
[Architecture](docs/architecture.md) · [Database](docs/database.md) · [API](docs/api.md) · [Security](docs/security.md) · [Deployment](docs/deployment.md) · [Operations](docs/operations.md) · [Wi-Fi / router](docs/router-integration.md) · [Testing](docs/testing.md)
