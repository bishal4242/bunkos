"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Clock, ChefHat, Bell, PartyPopper, Loader2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/client";
import { formatEur } from "@/lib/money";
import { formatParisTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { formatCollectionNumber } from "@/features/orders/estimate";
import { tokenFor } from "@/features/orders/order-store";

type View = {
  id: string;
  orderNumber: number;
  type: "DINE_IN" | "TAKEAWAY";
  status: string;
  tableNumber: number | null;
  collectionNumber: number | null;
  totalCents: number;
  refundedCents: number;
  estimatedReadyAt: string | null;
  items: { id: string; nameFr: string; nameEn: string; variantFr: string | null; variantEn: string | null; quantity: number; lineTotalCents: number; unavailable: boolean; options: { fr: string; en: string }[] }[];
};

const STEPS = ["PAID", "ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const;
const ICONS = [Check, Clock, ChefHat, Bell, PartyPopper];

/** Live order status. Polls the API (adaptive interval); the database is the source of truth. */
export function OrderTracker({ orderId }: { orderId: string }) {
  const { t, locale } = useI18n();
  const [order, setOrder] = useState<View | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const token = tokenFor(orderId);
    if (!token) {
      setMissing(true);
      return;
    }
    let stopped = false;
    let lastStatus = "PENDING_PAYMENT";
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}`, { headers: { "X-Order-Token": token }, cache: "no-store" });
        if (res.status === 404) return setMissing(true);
        if (res.ok) {
          const data = (await res.json()) as View;
          lastStatus = data.status;
          setOrder(data);
        }
      } catch {
        /* offline: keep last state and retry */
      }
      if (stopped) return;
      const delay = lastStatus === "PENDING_PAYMENT" ? 2000 : ["COMPLETED", "CANCELLED", "EXPIRED"].includes(lastStatus) ? 60_000 : 5000;
      timer = setTimeout(load, document.hidden ? Math.max(delay, 15_000) : delay);
    };
    void load();
    const onVisible = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [orderId]);

  if (missing) return <EmptyState title={t("order.notFound")}><ButtonLink href="/menu" className="mt-4">{t("order.newOrder")}</ButtonLink></EmptyState>;
  if (!order) return <div className="mx-auto max-w-xl space-y-4 pt-10"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;

  const stepIndex = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const pending = order.status === "PENDING_PAYMENT";
  const terminalBad = order.status === "CANCELLED" || order.status === "EXPIRED";

  return (
    <div className="mx-auto max-w-xl space-y-6 pb-16 pt-8">
      <div className="text-center">
        <p className="eyebrow">{t("order.title", { n: order.orderNumber })}</p>
        <AnimatePresence mode="wait">
          <motion.h1 key={order.status} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="display mt-3 text-4xl text-espresso-900">
            {t(`order.status${order.status}` as never)}
          </motion.h1>
        </AnimatePresence>
        {pending ? (
          <p className="mx-auto mt-3 flex max-w-sm items-center justify-center gap-2 text-sm text-charcoal-500">
            <Loader2 className="size-4 animate-spin" /> {t("order.confirming")}
          </p>
        ) : null}
        {order.status === "READY" ? <p className="mt-2 text-charcoal-700">{order.type === "DINE_IN" ? t("order.readyDineIn") : t("order.readyTakeaway")}</p> : null}
      </div>

      {order.type === "TAKEAWAY" && order.collectionNumber ? (
        <Card className="relative overflow-hidden p-8 text-center">
          <div className="pointer-events-none absolute -inset-20 -z-0 animate-aurora rounded-full bg-[radial-gradient(closest-side,rgba(122,106,224,0.18),transparent),radial-gradient(closest-side,rgba(125,154,74,0.16),transparent)] blur-2xl" aria-hidden />
          <p className="relative text-sm text-charcoal-500">{t("order.collection")}</p>
          <p className="display tabular relative mt-1 text-7xl tracking-tight text-espresso-900">{formatCollectionNumber(order.collectionNumber)}</p>
        </Card>
      ) : order.tableNumber ? (
        <Card className="p-5 text-center">
          <p className="display text-2xl">{t("order.table", { n: order.tableNumber })}</p>
        </Card>
      ) : null}

      {!pending && !terminalBad ? (
        <Card className="p-5">
          <ol className="grid grid-cols-5 gap-1" aria-label="progress">
            {STEPS.map((s, i) => {
              const Icon = ICONS[i]!;
              const done = i <= stepIndex;
              return (
                <li key={s} className="flex flex-col items-center gap-2 text-center">
                  <motion.span
                    initial={false}
                    animate={{ scale: i === stepIndex ? 1.12 : 1 }}
                    className={cn("grid size-10 place-items-center rounded-full transition-colors duration-500", done ? "bg-matcha-700 text-white" : "bg-cream-200 text-charcoal-500")}
                  >
                    <Icon className="size-4" />
                  </motion.span>
                  <span className={cn("text-[0.65rem] leading-tight", done ? "text-charcoal-900" : "text-charcoal-500")}>{t(`order.status${s}` as never).split(" ")[0]}</span>
                </li>
              );
            })}
          </ol>
          {order.estimatedReadyAt && stepIndex < 3 ? (
            <p className="mt-4 text-center text-sm text-charcoal-700">{t("order.estimated", { time: formatParisTime(new Date(order.estimatedReadyAt), locale) })}</p>
          ) : null}
        </Card>
      ) : null}

      <Card className="divide-y divide-espresso-900/[0.06] text-sm">
        {order.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-3 p-4">
            <div>
              <p className={cn("font-medium", i.unavailable && "line-through opacity-60")}>
                {i.quantity} × {locale === "en" ? i.nameEn : i.nameFr}
              </p>
              <p className="text-xs text-charcoal-500">{[locale === "en" ? i.variantEn : i.variantFr, ...i.options.map((o) => (locale === "en" ? o.en : o.fr))].filter(Boolean).join(" · ")}</p>
              {i.unavailable ? <p className="mt-1 text-xs text-ember-500">{t("order.itemUnavailable")}</p> : null}
            </div>
            <span className="tabular">{formatEur(i.lineTotalCents, locale)}</span>
          </div>
        ))}
        <div className="flex justify-between p-4 font-semibold">
          <span>{t("cart.total")}</span>
          <span className="tabular">{formatEur(order.totalCents, locale)}</span>
        </div>
        {order.refundedCents > 0 ? <p className="p-4 text-sm text-matcha-700">{t("order.refunded", { amount: formatEur(order.refundedCents, locale) })}</p> : null}
      </Card>

      <div className="text-center">
        <ButtonLink href="/menu" variant="secondary">
          {t("order.newOrder")}
        </ButtonLink>
      </div>
    </div>
  );
}
