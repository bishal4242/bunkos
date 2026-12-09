# Operations runbook

## Daily use
- **Opening**: open `/kitchen/orders` on the tablet, sign in, tap **Activer le son**. Status pill should read "Temps réel".
- **New order**: chime + violet highlight. Accept → Préparer → Prête → Servie à table / Retirée.
- **Product runs out**: on the order card, tap ⊘ next to the item. The product is removed from the menu and the order is flagged for a manager (refund the item or offer a replacement). Restock in Admin → Stock or Produits → "Rendre disponible".
- **Table leaves**: Admin → Tables → Libérer (ends that table's sessions).
- **Closing**: nothing to do; unpaid orders expire automatically after the payment delay.

## Incidents

| Symptom | Likely cause | Action |
|---|---|---|
| Banner "commande en ligne pas encore activée" | No router adapter, network auth required | Expected until the adapter exists (router-integration.md). |
| Customer paid but order stays "En attente de confirmation" | Webhook not delivered | Stripe Dashboard → Webhooks → check failures. Then Admin → Commandes → order → "Resynchroniser avec Stripe". Fix the endpoint/secret. |
| Kitchen shows "Hors ligne" | Tablet Wi-Fi / app down | Check tablet network, `/api/health`. Orders are safe in the database; the board catches up on reconnect. |
| "Actualisation auto" instead of "Temps réel" | Realtime unavailable or policy missing | Board still updates every 5 s. Check `realtime-policies.sql` was applied. |
| Order flagged "Paiement incohérent" | Amount mismatch (should never happen) | Do not serve; compare in Stripe; refund; report to developer. |
| "Payé après annulation — rembourser" | Customer paid after cancellation | Refund from the order page. |
| Stripe outage | Stripe API down | Customers see "paiement momentanément indisponible"; orders are kept, payment retry works once Stripe is back. Take orders at the counter meanwhile. |
| Lost/stolen printed QR | — | Admin → QR codes → Révoquer or Régénérer, reprint. |
| Staff member leaves | — | Admin → Équipe → Révoquer (immediate sign-out + ban). |

## Refunds
Admin → Commandes → order → Remboursement (partial or full). Refund status follows Stripe (`PENDING` → `SUCCEEDED`). If it stays PENDING after an error, use "Relancer le remboursement" (same idempotency key: no double refund).

## Backups & recovery
- Production Supabase on a plan with daily backups **and Point-in-Time Recovery**.
- Quarterly restore drill: restore PITR into a new project, point a Preview deployment at it, check `/api/health` and the last day's orders.
- Recovery order: restore DB → redeploy (migrations are idempotent) → in Stripe, list payments since the restore point and run "Resynchroniser" on affected orders (or re-send webhooks from the Stripe Dashboard; duplicates are ignored safely).

## GDPR
- Privacy requests arrive in Admin → Paramètres. Respond within one month (art. 12). For access requests, search orders by date/amount the requester provides; BUNA OS stores no names or emails for customers.
- Retention cron runs daily (notes erased after the configured days; sessions after 30 days). Accounting records are kept 10 years.
- Register BUNA OS in BUNA's record of processing activities (Stripe and Supabase as processors; sign their DPAs).

## Updating the menu
- Add/edit in Admin → Produits. Prices apply to new orders only.
- Allergens: tick each regulated allergen and confirm verification; until then customers are told to ask the team.
- To re-import missing website products: `pnpm menu:import` (adds only products that don't exist; they land in Validation du menu).
