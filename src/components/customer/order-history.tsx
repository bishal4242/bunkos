"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Receipt, ChevronRight } from "lucide-react";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { ButtonLink } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { formatParisDateTime } from "@/lib/time";
import { readStoredOrders, type StoredOrder } from "@/features/orders/order-store";

/** Orders placed from this device (stored locally; no account needed). */
export function OrderHistory() {
  const { t, locale } = useI18n();
  const [orders, setOrders] = useState<StoredOrder[] | null>(null);
  useEffect(() => setOrders(readStoredOrders()), []);

  if (!orders) return <Skeleton className="mt-8 h-48" />;
  return (
    <div className="mx-auto max-w-xl pb-16 pt-8">
      <h1 className="display mb-6 text-4xl text-espresso-900">{t("order.history")}</h1>
      {orders.length === 0 ? (
        <EmptyState icon={<Receipt className="size-6" />} title={t("order.historyEmpty")}>
          <ButtonLink href="/menu" className="mt-4">
            {t("cart.browse")}
          </ButtonLink>
        </EmptyState>
      ) : (
        <Card className="divide-y divide-espresso-900/[0.06]">
          {orders.map((o) => (
            <Link key={o.id} href={`/order/${o.id}`} className="flex items-center justify-between p-4 hover:bg-cream-50">
              <span>
                <span className="block font-medium">{t("order.title", { n: o.number })}</span>
                <span className="block text-xs text-charcoal-500">{formatParisDateTime(new Date(o.createdAt), locale)}</span>
              </span>
              <ChevronRight className="size-4 text-charcoal-500" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
