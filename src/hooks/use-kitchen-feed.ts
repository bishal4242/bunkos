"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/auth/supabase-browser";
import type { KitchenOrder } from "@/services/order-service";

export type FeedStatus = "live" | "polling" | "offline";

/**
 * Kitchen data feed.
 *  - Supabase Realtime private broadcast channel "kitchen" → immediate refetch on any change.
 *  - Polling every 15 s regardless (and every 5 s while Realtime is down) as a safety net.
 *  - Refetch on reconnect (online / visibility). The API/database is always the source of truth.
 */
export function useKitchenFeed(initial: KitchenOrder[], onNewPaid: (order: KitchenOrder) => void) {
  const [orders, setOrders] = useState(initial);
  const [status, setStatus] = useState<FeedStatus>("polling");
  const [lastSync, setLastSync] = useState<Date>(new Date());
  const known = useRef(new Set(initial.map((o) => o.id)));
  const onNewRef = useRef(onNewPaid);
  onNewRef.current = onNewPaid;
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/kitchen/orders", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.href = "/staff/login";
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { orders: KitchenOrder[] };
      for (const o of data.orders) {
        if (!known.current.has(o.id) && o.status === "PAID") onNewRef.current(o);
        known.current.add(o.id);
      }
      setOrders(data.orders);
      setLastSync(new Date());
      setStatus((s) => (s === "offline" ? "polling" : s));
    } catch {
      setStatus("offline");
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const supabase = supabaseBrowser();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel("kitchen", { config: { private: true } })
        .on("broadcast", { event: "order" }, () => void refresh())
        .subscribe((status) => {
          const s = String(status);
          if (s === "SUBSCRIBED") {
            setStatus("live");
            void refresh(); // catch up on anything missed while connecting
          } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setStatus("polling");
        });
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [refresh]);

  useEffect(() => {
    const interval = setInterval(() => void refresh(), status === "live" ? 15_000 : 5_000);
    const onOnline = () => void refresh();
    const onVisible = () => !document.hidden && void refresh();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, status]);

  return { orders, setOrders, status, lastSync, refresh };
}
