# Testing

| Suite | Command | Needs | Covers |
|---|---|---|---|
| Unit | `pnpm test` (projects `unit` + `security`) | nothing | pricing & supplements, VAT, order/payment state machines, collection numbers, ETA, cart, money parsing, Paris time, CSV injection, i18n parity, menu dataset, CSP, signed tokens (expiry, tampering, type confusion), QR tokens, Wi-Fi gate (fail closed), RBAC & escalation, API schema tampering |
| DB integrity | `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/integration/sql/constraints.sql` | migrated PostgreSQL | 22 constraint/trigger checks (snapshots immutable, audit append-only, no over-refund, uniqueness…) |
| Integration | `pnpm test:integration` | `TEST_DATABASE_URL` (migrated); `STRIPE_TEST_SECRET_KEY` for order creation | webhook processing (duplicates, concurrency, out-of-order, amount mismatch, refunds, stock, occupancy), signature verification & replay, kitchen transitions & concurrency, IDOR, QR lifecycle, Wi-Fi sessions & replay, idempotent order creation with Stripe test mode |
| End-to-end | `E2E_BASE_URL=… pnpm test:e2e` | deployed preview with test data (see `.env.example` E2E vars) | customer cart/menu/i18n, takeaway payment success & decline (Stripe test cards), dine-in QR, kitchen workflow, admin MFA + menu + QR, black-box security (headers, auth, CSRF, tampering, IDOR, webhook, cron) |

Stripe test cards: `4242 4242 4242 4242` (success), `4000 0000 0000 0002` (declined), `4000 0025 0000 3155` (3-D Secure).

## What was executed while building this repository
The build environment had no package registry access, so Next.js, Prisma, Stripe and Vitest could not be installed there. What *was* run:
- All unit + security tests (83) through a Vitest-compatible runner, with a mutation check confirming tests fail when pricing rules are broken.
- Strict TypeScript on all framework-free modules (0 errors).
- Both SQL migrations applied to PostgreSQL 16; the 22 database integrity checks; a 16-client concurrency test of the collection-number counter (400/400 unique); the full menu seed loaded; analytics SQL verified with sample data (Paris day boundaries, refunds, expired orders excluded); Realtime RLS policies exercised with Supabase stand-ins.
- Syntax + import/export resolution for all 180 source files; TOTP helper against RFC 6238 vectors.

**Not yet executed** (run them in CI or locally after `pnpm install`): `pnpm typecheck` and `pnpm lint` with real packages, `pnpm build`, the Prisma drift check, the integration suite, and the E2E suite.
