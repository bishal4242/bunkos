"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Receipt } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { setLocale } from "@/i18n/actions";
import { useCart } from "./cart-provider";

export function SiteHeader({ tableNumber }: { tableNumber: number | null }) {
  const { t, locale } = useI18n();
  const { count, hydrated } = useCart();
  const router = useRouter();
  const [pending, start] = useTransition();

  const switchLocale = () =>
    start(async () => {
      await setLocale(locale === "fr" ? "en" : "fr");
      router.refresh();
    });

  return (
    <header className="sticky top-0 z-40 border-b hairline bg-cream-100/80 backdrop-blur-xl no-print">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-baseline gap-2" aria-label="BUNA — accueil">
          <span className="display text-2xl font-semibold tracking-tight text-espresso-900">BUNA</span>
          {tableNumber ? <span className="rounded-full bg-matcha-100 px-2 py-0.5 text-xs font-medium text-matcha-700">{t("order.table", { n: tableNumber })}</span> : null}
        </Link>
        <nav className="flex items-center gap-1">
          <Link href="/menu" className="hidden rounded-full px-3 py-2 text-sm text-charcoal-700 hover:bg-espresso-900/5 sm:block">
            {t("nav.menu")}
          </Link>
          <Link href="/order/history" className="grid size-10 place-items-center rounded-full text-charcoal-700 hover:bg-espresso-900/5" aria-label={t("nav.orders")}>
            <Receipt className="size-[18px]" />
          </Link>
          <button
            onClick={switchLocale}
            disabled={pending}
            className="h-10 rounded-full px-3 text-xs font-semibold tracking-wider text-charcoal-700 hover:bg-espresso-900/5"
            aria-label={t("nav.language")}
          >
            {locale === "fr" ? "EN" : "FR"}
          </button>
          <Link href="/cart" className="relative ml-1 inline-flex h-10 items-center gap-2 rounded-full bg-espresso-900 pl-3.5 pr-4 text-sm font-medium text-cream-50 shadow-soft" aria-label={t("nav.cart")}>
            <ShoppingBag className="size-4" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={hydrated ? count : "x"}
                initial={{ y: -10, opacity: 0, scale: 0.6 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 10, opacity: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 28 }}
                className="tabular min-w-3 text-center"
              >
                {hydrated ? count : 0}
              </motion.span>
            </AnimatePresence>
          </Link>
        </nav>
      </div>
    </header>
  );
}
