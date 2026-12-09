# Deployment (GitHub + Vercel + Supabase + Stripe)

Environments: **Development** (local), **Preview/Staging** (Vercel preview deployments, Stripe test mode, separate Supabase project), **Production** (`www.buna-cs.fr` or a sub-domain such as `commande.buna-cs.fr`, Stripe live mode).

## 1. Repository
```bash
git init && git add . && git commit -m "BUNA OS"
gh repo create buna-os --private --source . --push
pnpm install                      # creates pnpm-lock.yaml — commit it
pnpm typecheck && pnpm lint && pnpm test
```

## 2. Supabase (one project per environment, region eu-west-3 Paris)
1. Create the project. Settings → Database: copy the **pooled** (port 6543, transaction mode) URL → `DATABASE_URL` with `?pgbouncer=true&connection_limit=1`, and the **direct/session** (port 5432) URL → `DIRECT_URL`.
2. Apply migrations from your machine: `DATABASE_URL=… DIRECT_URL=… pnpm db:migrate:deploy`, then `pnpm db:seed`.
3. SQL editor: run `supabase/realtime-policies.sql`. Realtime → Settings: disable public channel access.
4. Auth → Providers: Email on; disable sign-ups (staff are invited); enable leaked-password protection. Auth → MFA: enable TOTP. URL configuration: Site URL = `APP_URL`, redirect `APP_URL/staff/login`.
5. Storage: create a **public** bucket `product-images` (5 MB limit, image MIME types only).
6. Create the first owner: `OWNER_EMAIL=… OWNER_NAME=… APP_URL=… pnpm owner:bootstrap` (with the Supabase vars set).

## 3. Stripe
1. Activate the account (business details, French bank account). Payment methods: Cards, Apple Pay, Google Pay enabled.
2. Developers → Webhooks → add endpoint `https://<domain>/api/payments/webhook` with events: `payment_intent.succeeded`, `payment_intent.processing`, `payment_intent.payment_failed`, `payment_intent.canceled`, `payment_intent.requires_action`, `refund.created`, `refund.updated`, `refund.failed`, `charge.dispute.created`. Copy the signing secret → `STRIPE_WEBHOOK_SECRET`. Do this separately for test and live mode.
3. Settings → Payment method domains: add the production domain (and preview domain for testing). Download the Apple Pay association file and paste its content into `APPLE_PAY_DOMAIN_ASSOCIATION`; verify it is served at `/.well-known/apple-developer-merchantid-domain-association`.
4. **Apple Pay is not confirmed working until tested on a real iPhone with Safari over HTTPS** on the registered domain. Same for Google Pay on Android/Chrome.
5. Local webhooks: `stripe listen --forward-to localhost:3000/api/payments/webhook`.

## 4. Vercel
1. Import the GitHub repo. Framework: Next.js. Build command comes from `vercel.json` (`pnpm vercel-build` = `prisma generate && prisma migrate deploy && next build`). Region `cdg1` (Paris).
2. Environment variables: every variable of `.env.example` for **Production** and **Preview** separately (test keys for Preview). Mark secrets as Sensitive.
3. Domains: add the domain, HTTPS is automatic. Set `APP_URL` to it.
4. Crons are declared in `vercel.json`; Vercel sends `Authorization: Bearer $CRON_SECRET`.
5. Deployment protection for Preview deployments (Vercel Authentication) — but allow Stripe webhooks: use a dedicated staging domain without protection, or a protection bypass for automation.

### Migrations policy
`prisma migrate deploy` applies only committed migrations, never resets, and is a no-op when nothing is pending. It runs once per build, not at application start-up. For a risky migration: deploy it first on Preview against a copy of production data, take a backup/PITR mark, then promote.

## 5. Post-deploy smoke test
```bash
curl -s https://<domain>/api/health     # database ok, stripeMode, networkAuth
E2E_BASE_URL=https://<preview-domain> pnpm test:e2e --grep "security"
```
Then on site: publish a product, generate a table QR, scan it on a phone, place a test-mode order, watch it arrive on the kitchen tablet, complete it.

## 6. Monitoring
Set `SENTRY_DSN`/`NEXT_PUBLIC_SENTRY_DSN` (+ `SENTRY_AUTH_TOKEN` for source maps). Point an uptime monitor at `/api/health`. Optional: Vercel Log Drains (logs are JSON lines).
