-- Supabase Realtime authorization for the private "kitchen" broadcast channel.
-- Run once per Supabase project (SQL editor), AFTER `prisma migrate deploy`.
-- Only authenticated users who are active BUNA employees can receive kitchen signals.
-- Payloads contain only {kind, orderId, status}; screens then fetch details from the API.

-- Realtime → Settings: disable "Allow public access" so private channels are enforced.

ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "buna_staff_receive_kitchen" ON realtime.messages;
CREATE POLICY "buna_staff_receive_kitchen"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() = 'kitchen'
  AND realtime.messages.extension = 'broadcast'
  AND EXISTS (
    SELECT 1
    FROM public."User" u
    JOIN public."Employee" e ON e."userId" = u."id"
    WHERE u."authUserId" = (SELECT auth.uid())::text
      AND e."active" = true
      AND e."revokedAt" IS NULL
  )
);

-- No INSERT policy: browsers cannot send on this channel; the server publishes with the service role.

-- BUNA OS tables live in the public schema but are accessed only by the server (Prisma, as the
-- database owner). Block the PostgREST API for anon/authenticated roles entirely:
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t.tablename);
  END LOOP;
END $$;

-- The Realtime policy above needs to read User/Employee as the "authenticated" role.
GRANT SELECT ("id", "authUserId") ON public."User" TO authenticated;
GRANT SELECT ("userId", "active", "revokedAt") ON public."Employee" TO authenticated;
DROP POLICY IF EXISTS "self_user_row" ON public."User";
CREATE POLICY "self_user_row" ON public."User" FOR SELECT TO authenticated USING ("authUserId" = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "self_employee_row" ON public."Employee";
CREATE POLICY "self_employee_row" ON public."Employee" FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public."User" u WHERE u."id" = "Employee"."userId" AND u."authUserId" = (SELECT auth.uid())::text));
