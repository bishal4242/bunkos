import type { MenuProduct } from "./types";

/**
 * Authoritative server-side line pricing.
 * The client sends only identifiers (product slug, variant key, option value keys, quantity).
 * Every identifier is validated against the current menu and the price is computed here.
 */

export const MAX_QUANTITY_PER_LINE = 20;
export const MAX_LINES_PER_ORDER = 30;

export type LineSelection = {
  productSlug: string;
  variantKey?: string | null;
  options?: Record<string, string[]>;
  quantity: number;
};

export type PricedOption = {
  optionKey: string;
  optionNameFr: string;
  optionNameEn: string;
  valueKey: string;
  valueNameFr: string;
  valueNameEn: string;
  priceDeltaCents: number;
};

export type PricedLine = {
  productId: string;
  productSlug: string;
  productNameFr: string;
  productNameEn: string;
  variantKey: string | null;
  variantNameFr: string | null;
  variantNameEn: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  vatRateBps: number;
  options: PricedOption[];
  requiresKitchen: boolean;
};

export type PricingErrorCode =
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_UNAVAILABLE"
  | "VARIANT_REQUIRED"
  | "VARIANT_NOT_FOUND"
  | "VARIANT_UNAVAILABLE"
  | "UNKNOWN_OPTION"
  | "UNKNOWN_OPTION_VALUE"
  | "OPTION_VALUE_UNAVAILABLE"
  | "OPTION_REQUIRED"
  | "TOO_MANY_OPTION_VALUES"
  | "TOO_FEW_OPTION_VALUES"
  | "DUPLICATE_OPTION_VALUE"
  | "INVALID_QUANTITY"
  | "EMPTY_ORDER"
  | "TOO_MANY_LINES";

export class PricingError extends Error {
  constructor(
    public readonly code: PricingErrorCode,
    public readonly productSlug?: string,
  ) {
    super(productSlug ? `${code}: ${productSlug}` : code);
    this.name = "PricingError";
  }
}

export function priceLine(product: MenuProduct | undefined, selection: LineSelection): PricedLine {
  const slug = selection.productSlug;
  if (!product || product.slug !== slug || product.status !== "PUBLISHED") {
    throw new PricingError("PRODUCT_NOT_FOUND", slug);
  }
  if (!product.isAvailable || product.outOfStock) throw new PricingError("PRODUCT_UNAVAILABLE", slug);
  if (!Number.isInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > MAX_QUANTITY_PER_LINE) {
    throw new PricingError("INVALID_QUANTITY", slug);
  }

  // Variant: replaces the base price when the product has variants.
  let unitBase = product.basePriceCents;
  let variant: MenuProduct["variants"][number] | null = null;
  if (product.variants.length > 0) {
    if (!selection.variantKey) throw new PricingError("VARIANT_REQUIRED", slug);
    variant = product.variants.find((v) => v.key === selection.variantKey) ?? null;
    if (!variant) throw new PricingError("VARIANT_NOT_FOUND", slug);
    if (!variant.isAvailable) throw new PricingError("VARIANT_UNAVAILABLE", slug);
    unitBase = variant.priceCents;
  } else if (selection.variantKey) {
    throw new PricingError("VARIANT_NOT_FOUND", slug);
  }

  // Options: reject unknown groups, validate counts, sum deltas.
  const chosen = selection.options ?? {};
  for (const key of Object.keys(chosen)) {
    if (!product.options.some((o) => o.key === key)) throw new PricingError("UNKNOWN_OPTION", slug);
  }

  const pricedOptions: PricedOption[] = [];
  for (const option of product.options) {
    const keys = chosen[option.key] ?? [];
    if (new Set(keys).size !== keys.length) throw new PricingError("DUPLICATE_OPTION_VALUE", slug);
    const min = option.required ? Math.max(1, option.minSelect) : option.minSelect;
    const max = option.selection === "SINGLE" ? 1 : option.maxSelect;
    if (keys.length === 0 && option.required) throw new PricingError("OPTION_REQUIRED", slug);
    if (keys.length > 0 && keys.length < min) throw new PricingError("TOO_FEW_OPTION_VALUES", slug);
    if (keys.length > max) throw new PricingError("TOO_MANY_OPTION_VALUES", slug);
    for (const valueKey of keys) {
      const value = option.values.find((v) => v.key === valueKey);
      if (!value) throw new PricingError("UNKNOWN_OPTION_VALUE", slug);
      if (!value.isAvailable) throw new PricingError("OPTION_VALUE_UNAVAILABLE", slug);
      pricedOptions.push({
        optionKey: option.key,
        optionNameFr: option.nameFr,
        optionNameEn: option.nameEn,
        valueKey: value.key,
        valueNameFr: value.nameFr,
        valueNameEn: value.nameEn,
        priceDeltaCents: value.priceDeltaCents,
      });
    }
  }

  const unitPriceCents = unitBase + pricedOptions.reduce((sum, o) => sum + o.priceDeltaCents, 0);
  if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0) throw new PricingError("PRODUCT_UNAVAILABLE", slug);

  return {
    productId: product.id,
    productSlug: product.slug,
    productNameFr: product.nameFr,
    productNameEn: product.nameEn,
    variantKey: variant?.key ?? null,
    variantNameFr: variant?.nameFr ?? null,
    variantNameEn: variant?.nameEn ?? null,
    unitPriceCents,
    quantity: selection.quantity,
    lineTotalCents: unitPriceCents * selection.quantity,
    vatRateBps: product.vatRateBps,
    options: pricedOptions,
    requiresKitchen: product.requiresKitchen,
  };
}

export function priceCart(productsBySlug: Map<string, MenuProduct>, lines: LineSelection[]): PricedLine[] {
  if (lines.length === 0) throw new PricingError("EMPTY_ORDER");
  if (lines.length > MAX_LINES_PER_ORDER) throw new PricingError("TOO_MANY_LINES");
  return lines.map((line) => priceLine(productsBySlug.get(line.productSlug), line));
}

/** Default selection for a product page: default variant, default values of required groups. */
export function defaultSelection(product: MenuProduct): Omit<LineSelection, "quantity"> {
  const variant = product.variants.find((v) => v.isDefault && v.isAvailable) ?? product.variants.find((v) => v.isAvailable);
  const options: Record<string, string[]> = {};
  for (const option of product.options) {
    const defaults = option.values.filter((v) => v.isDefault && v.isAvailable).map((v) => v.key);
    if (defaults.length > 0) options[option.key] = option.selection === "SINGLE" ? defaults.slice(0, 1) : defaults;
  }
  return { productSlug: product.slug, variantKey: variant?.key ?? null, options };
}
