"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, Trash2, ShoppingBag, Armchair, Coffee, AlertTriangle } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Textarea } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/i18n/client";
import { formatEur } from "@/lib/money";
import { cn } from "@/lib/cn";
import { localized } from "@/features/menu/types";
import { useCart, type OrderMode } from "./cart-provider";
import { ProductCustomizer } from "./product-customizer";
import { ProductVisual } from "./product-visual";

export const NOTE_KEY = "buna.note.v1";

export function CartView({ tableNumber }: { tableNumber: number | null }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { lines, totals, dispatch, hasUnavailable, mode, setMode, hydrated, count } = useCart();
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      setNote(sessionStorage.getItem(NOTE_KEY) ?? "");
    } catch {
      /* ignore */
    }
  }, []);

  // Dine-in requires a verified table; default to it when a table session exists.
  useEffect(() => {
    if (!hydrated) return;
    if (tableNumber && !mode) setMode("DINE_IN");
    if (!tableNumber && mode === "DINE_IN") setMode("TAKEAWAY");
    if (!tableNumber && !mode) setMode("TAKEAWAY");
  }, [hydrated, tableNumber, mode, setMode]);

  if (!hydrated) return <div className="skeleton mt-8 h-64 rounded-2xl" />;
  if (count === 0)
    return (
      <EmptyState icon={<ShoppingBag className="size-6" />} title={t("cart.empty")}>
        <ButtonLink href="/menu" className="mt-4">
          {t("cart.browse")}
        </ButtonLink>
      </EmptyState>
    );

  const editingLine = lines.find((l) => l.id === editing);
  const modes: { key: OrderMode; label: string; hint: string; icon: React.ReactNode; disabled: boolean }[] = [
    { key: "DINE_IN", label: tableNumber ? t("checkout.dineInAt", { n: tableNumber }) : t("home.dineIn"), hint: t("home.dineInHint"), icon: <Armchair className="size-5" />, disabled: !tableNumber },
    { key: "TAKEAWAY", label: t("home.takeaway"), hint: t("home.takeawayHint"), icon: <Coffee className="size-5" />, disabled: false },
  ];

  return (
    <div className="grid gap-8 pb-16 pt-6 lg:grid-cols-[1fr_380px]">
      <section>
        <h1 className="display mb-6 text-4xl text-espresso-900">{t("cart.title")}</h1>
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {lines.map((line) => {
              const name = line.product ? localized(line.product, locale) : line.productSlug;
              const variant = line.product?.variants.find((v) => v.key === line.variantKey);
              const chosen = line.product
                ? Object.entries(line.options ?? {}).flatMap(([ok, vs]) => {
                    const opt = line.product!.options.find((o) => o.key === ok);
                    return vs.map((v) => (opt?.values.find((x) => x.key === v) ? localized(opt.values.find((x) => x.key === v)!, locale) : v));
                  })
                : [];
              return (
                <motion.li key={line.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40, height: 0 }} transition={{ duration: 0.25 }}>
                  <Card className={cn("flex gap-4 p-3", line.unitPriceCents === null && "ring-ember-500/40")}>
                    <ProductVisual name={name} categorySlug={line.product?.categorySlug ?? ""} imageUrl={line.product?.imageUrl ?? null} className="size-20 shrink-0 rounded-xl" size="thumb" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-charcoal-900">{name}</p>
                          <p className="text-xs text-charcoal-500">{[variant ? localized(variant, locale) : null, ...chosen].filter(Boolean).join(" · ")}</p>
                        </div>
                        <p className="tabular text-sm font-semibold">{line.unitPriceCents !== null ? formatEur(line.unitPriceCents * line.quantity, locale) : "—"}</p>
                      </div>
                      {line.unitPriceCents === null ? (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-ember-500">
                          <AlertTriangle className="size-3.5" /> {t("cart.unavailableLine")}
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex items-center rounded-full bg-cream-100 ring-1 ring-espresso-900/[0.08]">
                          <button className="grid size-8 place-items-center" onClick={() => dispatch({ type: "setQuantity", id: line.id, quantity: line.quantity - 1 })} aria-label="−">
                            <Minus className="size-3.5" />
                          </button>
                          <span className="tabular w-6 text-center text-sm font-medium">{line.quantity}</span>
                          <button className="grid size-8 place-items-center" onClick={() => dispatch({ type: "setQuantity", id: line.id, quantity: line.quantity + 1 })} aria-label="+">
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        {line.product && line.unitPriceCents !== null ? (
                          <button className="rounded-full px-3 py-1.5 text-xs font-medium text-charcoal-700 hover:bg-cream-200" onClick={() => setEditing(line.id)}>
                            {t("cart.edit")}
                          </button>
                        ) : null}
                        <button className="ml-auto grid size-8 place-items-center rounded-full text-charcoal-500 hover:bg-ember-500/10 hover:text-ember-500" onClick={() => dispatch({ type: "remove", id: line.id })} aria-label={t("cart.remove")}>
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </Card>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="p-5">
          <p className="mb-3 text-sm font-semibold">{t("cart.mode")}</p>
          <div className="grid gap-2" role="radiogroup" aria-label={t("cart.mode")}>
            {modes.map((m) => (
              <button
                key={m.key}
                role="radio"
                aria-checked={mode === m.key}
                disabled={m.disabled}
                onClick={() => setMode(m.key)}
                className={cn(
                  "flex items-center gap-3 rounded-xl p-3 text-left ring-1 transition",
                  mode === m.key ? "bg-espresso-900 text-cream-50 ring-espresso-900" : "bg-white ring-espresso-900/10 hover:ring-espresso-900/25",
                  m.disabled && "opacity-50",
                )}
              >
                {m.icon}
                <span>
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className={cn("block text-xs", mode === m.key ? "text-cream-200" : "text-charcoal-500")}>{m.hint}</span>
                </span>
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm font-medium" htmlFor="note">
            {t("cart.note")}
          </label>
          <Textarea
            id="note"
            className="mt-1.5 min-h-16 text-sm"
            maxLength={280}
            placeholder={t("cart.notePlaceholder")}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              try {
                sessionStorage.setItem(NOTE_KEY, e.target.value);
              } catch {
                /* ignore */
              }
            }}
          />
        </Card>
        <Card className="space-y-2 p-5 text-sm">
          <div className="flex justify-between text-charcoal-500">
            <span>{t("cart.vat")}</span>
            <span className="tabular">{formatEur(totals.vatCents, locale)}</span>
          </div>
          <div className="flex items-baseline justify-between border-t hairline pt-3">
            <span className="font-semibold">{t("cart.total")}</span>
            <motion.span key={totals.totalCents} initial={{ opacity: 0.4, y: -4 }} animate={{ opacity: 1, y: 0 }} className="tabular display text-3xl text-espresso-900">
              {formatEur(totals.totalCents, locale)}
            </motion.span>
          </div>
          <p className="text-xs text-charcoal-500">{t("cart.pricesNote")}</p>
          <Button size="lg" className="mt-2 w-full" disabled={hasUnavailable || !mode} onClick={() => router.push("/checkout")}>
            {t("cart.checkout")}
          </Button>
        </Card>
      </aside>

      <Modal open={Boolean(editingLine)} onClose={() => setEditing(null)} title={t("cart.edit")}>
        {editingLine?.product ? (
          <ProductCustomizer
            product={editingLine.product}
            editing={{ lineId: editingLine.id, variantKey: editingLine.variantKey, options: editingLine.options, quantity: editingLine.quantity }}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Modal>
    </div>
  );
}
