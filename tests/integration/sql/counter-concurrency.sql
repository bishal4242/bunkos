-- Concurrency check for the daily counter (collection / order numbers).
-- Usage (needs a migrated database and a helper table):
--   psql "$TEST_DATABASE_URL" -c 'CREATE TABLE IF NOT EXISTS counter_log(v int); TRUNCATE counter_log; DELETE FROM "DailyCounter";'
--   pgbench "$TEST_DATABASE_URL" -n -c 16 -j 8 -t 25 -f tests/integration/sql/counter-concurrency.sql
--   psql "$TEST_DATABASE_URL" -c 'SELECT count(*), count(DISTINCT v), min(v), max(v) FROM counter_log; DROP TABLE counter_log;'
-- Expected: 400 | 400 | 1 | 400  (no duplicates, no gaps)
BEGIN;
INSERT INTO "DailyCounter" ("serviceDate","kind","value") VALUES ('2026-12-09'::date,'collection',1)
ON CONFLICT ("serviceDate","kind") DO UPDATE SET "value" = "DailyCounter"."value" + 1 RETURNING "value" \gset
INSERT INTO counter_log VALUES (:value);
COMMIT;
