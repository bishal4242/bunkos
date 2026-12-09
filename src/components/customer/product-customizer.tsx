"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Minus, Plus, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/client";
import { formatDelta, formatEur } from "@/lib/money";
import { cn } from "@/lib/cn";
import { defaultSelection, PricingError, priceLine } from "@/features/menu/pricing";
import { localized, localizedDescription, type MenuProduct } from "@/features/menu/types";
import { useCart } from "./cart-provider";
import { ProductVisual } from "./product-visual";

/**
 * Product configuration. Shows every supplement's price before adding; the running total is
 * computed with the same pricing function the server uses (the server still re-prices).
 */
export function ProductCustomizer({
  product,
  onDone,
  editing,
}: {
  product: MenuProduct;
  onDone?: () => void;
  editing?: { lineId: string; variantKey?: string | null; options?: Record<string, string[]>; quantity: number };
}) {
  const { t, locale } = useI18n();
  const { dispatch } = useCart();
  const toast = useToast();
  const initial = editing ?? { ...defaultSelection(product), quantity: 1 };
  const [variantKey, setVariantKey] = useState<string | null>(initial.variantKey ?? null);
  const [options, setOptions] = useState<Record<string, string[]>>(initial.options ?? {});
  const [quantity, setQuantity] = useState(initial.quantity);

  const priced = useMemo(() => {
    try {
      return { line: priceLine(product, { productSlug: product.slug, variantKey, options, quantity }), error: null };
    } catch (e) {
      return { line: null, error: e instanceof PricingError ? e.code : "UNKNOWN" };
    }
  }, [product, variantKey, options, quantity]);

  const toggle = (optionKey: string, valueKey: string, single: boolean) =>
    setOptions((prev) => {
      const current = prev[optionKey] ?? [];
      const has = current.includes(valueKey);
      const option = product.options.find((o) => o.key === optionKey)!;
      let next: string[];
      if (single) next = has && !option.required ? [] : [valueKey];
      else next = has ? current.filter((v) => v !== valueKey) : current.length < option.maxSelect ? [...current, valueKey] : current;
      return { ...prev, [optionKey]: next };
    });

  const submit = () => {
    if (!priced.line) return;
    const line = { productSlug: product.slug, variantKey, options, quantity };
    if (editing) dispatch({ type: "replace", id: editing.lineId, line });
    else dispatch({ type: "add", line });
    toast(t("product.added"), "success");
    onDone?.();
  };

  const description = localizedDescription(product, locale);
  const unavailable = !product.isAvailable || product.outOfStock;

  return (
    <div className="flex flex-col">
      <ProductVisual name={localized(product, locale)} categorySlug={product.categorySlug} imageUrl={product.imageUrl} imageAlt={product.imageAlt} className="aspect-[16/10] w-full" size="hero" priority />
      <div className="space-y-6 p-6">
        <div>
          <h2 className="display text-3xl text-espresso-900">{localized(product, locale)}</h2>
          {description ? <p className="mt-2 text-[0.95rem] leading-relaxed text-charcoal-500">{description}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {product.requiresKitchen ? <Badge tone="amber">{t("menu.kitchenOnly")}</Badge> : null}
            {product.dietaryTags.map((tag) => (
              <Badge key={tag} tone="matcha">
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        {product.variants.length > 0 ? (
          <fieldset>
            <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-charcoal-900">
              {t("product.variants")} <Badge>{t("product.required")}</Badge>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {product.variants.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  disabled={!v.isAvailable}
                  onClick={() => setVariantKey(v.key)}
                  aria-pressed={variantKey === v.key}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-4 py-3 text-left text-sm ring-1 transition",
                    variantKey === v.key ? "bg-espresso-900 text-cream-50 ring-espresso-900" : "bg-white ring-espresso-900/10 hover:ring-espresso-900/25",
                    !v.isAvailable && "opacity-40",
                  )}
                >
                  <span className="font-medium">{localized(v, locale)}</span>
                  <span className="tabular">{formatEur(v.priceCents, locale)}</span>
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        {product.options.map((option) => {
          const single = option.selection === "SINGLE";
          const selected = options[option.key] ?? [];
          return (
            <fieldset key={option.key}>
              <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-charcoal-900">
                {localized(option, locale)}
                <Badge tone={option.required ? "violet" : "neutral"}>{option.required ? t("product.required") : single ? t("product.optional") : t("product.chooseUpTo", { n: option.maxSelect })}</Badge>
              </legend>
              <div className="divide-y divide-espresso-900/[0.06] overflow-hidden rounded-xl bg-white ring-1 ring-espresso-900/[0.08]">
                {option.values.map((value) => {
                  const on = selected.includes(value.key);
                  return (
                    <button
                      key={value.key}
                      type="button"
                      disabled={!value.isAvailable}
                      onClick={() => toggle(option.key, value.key, single)}
                      aria-pressed={on}
                      className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm transition hover:bg-cream-50", !value.isAvailable && "opacity-40")}
                    >
                      <span className={cn("grid size-5 shrink-0 place-items-center ring-1 transition", single ? "rounded-full" : "rounded-md", on ? "bg-matcha-700 text-white ring-matcha-700" : "ring-espresso-900/25")}>
                        {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </span>
                      <span className="flex-1 text-charcoal-900">{localized(value, locale)}</span>
                      <span className="tabular text-charcoal-500">{formatDelta(value.priceDeltaCents, locale)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        <section aria-labelledby="allergens" className="rounded-xl bg-cream-200/60 p-4 text-sm">
          <h3 id="allergens" className="mb-1 font-semibold text-charcoal-900">
            {t("product.allergens")}
          </h3>
          {!product.allergensVerified ? (
            <p className="flex gap-2 text-charcoal-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
              {t("product.allergensUnverified")}
            </p>
          ) : product.allergens.length === 0 ? (
            <p className="text-charcoal-700">{t("product.allergensNone")}</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {product.allergens.map((a) => (
                <li key={a.code}>
                  <Badge tone={a.presence === "CONTAINS" ? "ember" : "amber"}>
                    {a.presence === "MAY_CONTAIN" ? `${t("product.mayContain")} : ` : ""}
                    {localized(a, locale)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="sticky bottom-0 flex items-center gap-3 border-t hairline bg-cream-50/95 p-4 backdrop-blur">
        <div className="flex items-center rounded-full bg-white ring-1 ring-espresso-900/10" role="group" aria-label={t("product.quantity")}>
          <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-cream-100" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="−">
            <Minus className="size-4" />
          </button>
          <motion.span key={quantity} initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="tabular w-7 text-center font-semibold" aria-live="polite">
            {quantity}
          </motion.span>
          <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-cream-100" onClick={() => setQuantity((q) => Math.min(20, q + 1))} aria-label="+">
            <Plus className="size-4" />
          </button>
        </div>
        <Button size="lg" className="flex-1" disabled={unavailable || !priced.line} onClick={submit}>
          {unavailable
            ? t("menu.unavailable")
            : t(editing ? "product.update" : "product.add", { price: priced.line ? formatEur(priced.line.lineTotalCents, locale) : "—" })}
        </Button>
      </div>
    </div>
  );
}
