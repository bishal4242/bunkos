import "server-only";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";

export const KITCHEN_TOPIC = "kitchen";

export type KitchenEvent = { kind: "order.paid" | "order.updated"; orderId: string; status: string };

/**
 * Sends a tiny "something changed" signal to staff screens over Supabase Realtime
 * (private broadcast channel, authorized by the RLS policy in supabase/realtime-policies.sql).
 * The payload carries no personal data; screens re-fetch the order from the API.
 * Best-effort by design: the database is the source of truth and kitchen screens also
 * poll, so a failed broadcast only delays an update by a few seconds.
 */
export async function publishKitchenEvent(event: KitchenEvent): Promise<void> {
  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env();
  try {
    const res = await fetch(`${NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        // Legacy service_role keys are JWTs; new "sb_secret_" keys go in the apikey header only.
        ...(SUPABASE_SERVICE_ROLE_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` } : {}),
      },
      body: JSON.stringify({ messages: [{ topic: KITCHEN_TOPIC, event: "order", payload: event, private: true }] }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) log.warn("realtime_publish_failed", { status: res.status, orderId: event.orderId });
  } catch (error) {
    log.warn("realtime_publish_failed", { error, orderId: event.orderId });
  }
}
