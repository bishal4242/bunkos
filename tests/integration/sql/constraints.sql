-- Database integrity tests (run against a migrated, empty database):
--   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/integration/sql/constraints.sql
-- Each block expects a specific failure; the script raises if a protection is missing.
\set QUIET on
BEGIN;

INSERT INTO "CoffeeTable"("id","number","updatedAt") VALUES ('11111111-1111-4111-8111-111111111111', 1, now());
INSERT INTO "Order"("id","orderNumber","type","serviceDate","tableId","accessTokenHash","idempotencyKey","subtotalCents","vatCents","totalCents","updatedAt")
VALUES ('22222222-2222-4222-8222-222222222222', 1, 'DINE_IN', '2026-12-09', '11111111-1111-4111-8111-111111111111', 'h', 'k1', 500, 45, 500, now());
INSERT INTO "OrderItem"("id","orderId","productSlug","productNameFr","productNameEn","unitPriceCents","quantity","lineTotalCents","vatRateBps","allergenSnapshot","allergensVerified")
VALUES ('33333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222', 'latte', 'Latte', 'Latte', 500, 1, 500, 1000, '[]', false);
INSERT INTO "Payment"("id","orderId","amountCents","updatedAt") VALUES ('44444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', 500, now());

CREATE FUNCTION pg_temp.expect_error(stmt text, label text) RETURNS void AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'PASS  %', label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL  % (statement succeeded but should have been rejected)', label;
END;
$$ LANGUAGE plpgsql;

SELECT pg_temp.expect_error($$UPDATE "OrderItem" SET "lineTotalCents" = 1 WHERE true$$, 'line total must equal unit × quantity');
SELECT pg_temp.expect_error($$UPDATE "Order" SET "totalCents" = 499 WHERE true$$, 'total must equal VAT-inclusive subtotal');
SELECT pg_temp.expect_error($$INSERT INTO "Order"("id","orderNumber","type","serviceDate","accessTokenHash","idempotencyKey","subtotalCents","vatCents","totalCents","updatedAt") VALUES (gen_random_uuid(), 2, 'DINE_IN', '2026-12-09', 'h', 'k2', 100, 9, 100, now())$$, 'dine-in order requires a table');
SELECT pg_temp.expect_error($$INSERT INTO "Order"("id","orderNumber","type","serviceDate","accessTokenHash","idempotencyKey","subtotalCents","vatCents","totalCents","updatedAt") VALUES (gen_random_uuid(), 1, 'TAKEAWAY', '2026-12-09', 'h', 'k3', 100, 9, 100, now())$$, 'order number unique per day');
SELECT pg_temp.expect_error($$INSERT INTO "Order"("id","orderNumber","type","serviceDate","accessTokenHash","idempotencyKey","subtotalCents","vatCents","totalCents","updatedAt") VALUES (gen_random_uuid(), 9, 'TAKEAWAY', '2026-12-09', 'h', 'k1', 100, 9, 100, now())$$, 'idempotency key unique (no duplicate orders)');
SELECT pg_temp.expect_error($$INSERT INTO "Order"("id","orderNumber","type","serviceDate","accessTokenHash","idempotencyKey","subtotalCents","vatCents","totalCents","currency","updatedAt") VALUES (gen_random_uuid(), 10, 'TAKEAWAY', '2026-12-09', 'h', 'k4', 100, 9, 100, 'USD', now())$$, 'currency is EUR only');
SELECT pg_temp.expect_error($$UPDATE "Order" SET "collectionNumber" = 5 WHERE "type" = 'DINE_IN'$$, 'collection numbers only on takeaway');
SELECT pg_temp.expect_error($$INSERT INTO "Payment"("id","orderId","amountCents","updatedAt") VALUES (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 500, now())$$, 'one payment per order (no duplicate charge record)');
SELECT pg_temp.expect_error($$UPDATE "Payment" SET "refundedCents" = 501 WHERE true$$, 'cannot refund more than was paid');
SELECT pg_temp.expect_error($$INSERT INTO "Refund"("id","paymentId","idempotencyKey","amountCents","reason","updatedAt") VALUES (gen_random_uuid(), '44444444-4444-4444-8444-444444444444', 'r1', 0, 'x', now())$$, 'refund amount positive');
SELECT pg_temp.expect_error($$INSERT INTO "OrderItem"("id","orderId","productSlug","productNameFr","productNameEn","unitPriceCents","quantity","lineTotalCents","vatRateBps","allergenSnapshot","allergensVerified") VALUES (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'x', 'x', 'x', 100, 0, 0, 1000, '[]', false)$$, 'quantity at least 1');

-- Mark paid; the price snapshot is now frozen.
UPDATE "Order" SET "status" = 'PAID', "paidAt" = now() WHERE "id" = '22222222-2222-4222-8222-222222222222';
SELECT pg_temp.expect_error($$UPDATE "OrderItem" SET "unitPriceCents" = 100, "lineTotalCents" = 100 WHERE true$$, 'paid order line prices are immutable');
SELECT pg_temp.expect_error($$UPDATE "OrderItem" SET "productNameFr" = 'Autre' WHERE true$$, 'paid order product names are immutable');
SELECT pg_temp.expect_error($$UPDATE "Order" SET "subtotalCents" = 100, "totalCents" = 100 WHERE true$$, 'paid order totals are immutable');
UPDATE "OrderItem" SET "unavailable" = true WHERE true; -- allowed: kitchen reports a missing product
\echo PASS  kitchen can still flag an item unavailable after payment

INSERT INTO "AuditLog"("id","action","entityType") VALUES (gen_random_uuid(), 'test', 'Test');
SELECT pg_temp.expect_error($$UPDATE "AuditLog" SET "action" = 'tampered' WHERE true$$, 'audit log cannot be edited');
SELECT pg_temp.expect_error($$DELETE FROM "AuditLog" WHERE true$$, 'audit log cannot be deleted');

INSERT INTO "NetworkSession"("id","provider","assertionNonceHash","expiresAt") VALUES (gen_random_uuid(), 'x', 'nonce-1', now() + interval '1 hour');
SELECT pg_temp.expect_error($$INSERT INTO "NetworkSession"("id","provider","assertionNonceHash","expiresAt") VALUES (gen_random_uuid(), 'x', 'nonce-1', now() + interval '1 hour')$$, 'captive-portal assertion cannot be replayed');

INSERT INTO "QRToken"("id","tableId","tokenHash","tokenHint") VALUES (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', 'hash-1', 'abc');
SELECT pg_temp.expect_error($$INSERT INTO "QRToken"("id","tableId","tokenHash","tokenHint") VALUES (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', 'hash-1', 'abc')$$, 'QR token hashes are unique');

SELECT pg_temp.expect_error($$INSERT INTO "BusinessSettings"("id","updatedAt") VALUES (2, now())$$, 'business settings is a singleton');
SELECT pg_temp.expect_error($$INSERT INTO "OpeningHours"("id","scope","weekday","opensAt","closesAt") VALUES (gen_random_uuid(), 'SHOP', 8, '08:00', '19:00')$$, 'weekday must be ISO 1–7');
SELECT pg_temp.expect_error($$INSERT INTO "OpeningHours"("id","scope","weekday","opensAt","closesAt") VALUES (gen_random_uuid(), 'SHOP', 1, '8h', '19:00')$$, 'hours must be HH:MM');

ROLLBACK;
\echo All database integrity checks passed.
