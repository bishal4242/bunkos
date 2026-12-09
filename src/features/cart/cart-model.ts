import type { LineSelection } from "@/features/menu/pricing";
import type { MenuProduct } from "@/features/menu/types";

/**
 * Client-side cart model. Prices here are for display only; the server re-prices
 * every line from the database when the order is created.
 */

export type CartLine = LineSelection & { id: string };

export type CartState = { version: 1; lines: CartLine[]; updatedAt: number };

export const EMPTY_CART: CartState = { version: 1, lines: [], updatedAt: 0 };

/** Stable identity of a configured product: same product + variant + options → same line. */
export function lineKey(line: Omit<LineSelection, "quantity">): string {
  const options = Object.entries(line.options ?? {})
    .filter(([, values]) => values.length > 0)
    .map(([k, values]) => `${k}=${[...values].sort().join("+")}`)
    .sort()
    .join("&");
  return `${line.productSlug}|${line.variantKey ?? ""}|${options}`;
}

export type CartAction =
  | { type: "add"; line: LineSelection }
  | { type: "remove"; id: string }
  | { type: "setQuantity"; id: string; quantity: number }
  | { type: "replace"; id: string; line: LineSelection }
  | { type: "clear" }
  | { type: "hydrate"; state: CartState };

const MAX_QTY = 20;

export function cartReducer(state: CartState, action: CartAction, now: number = Date.now()): CartState {
  switch (action.type) {
    case "hydrate":
      return action.state;
    case "clear":
      return { ...EMPTY_CART, updatedAt: now };
    case "add": {
      const id = lineKey(action.line);
      const existing = state.lines.find((l) => l.id === id);
      const lines = existing
        ? state.lines.map((l) => (l.id === id ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + action.line.quantity) } : l))
        : [...state.lines, { ...action.line, quantity: Math.min(MAX_QTY, action.line.quantity), id }];
      return { version: 1, lines, updatedAt: now };
    }
    case "remove":
      return { version: 1, lines: state.lines.filter((l) => l.id !== action.id), updatedAt: now };
    case "setQuantity": {
      if (action.quantity <= 0) return cartReducer(state, { type: "remove", id: action.id }, now);
      return {
        version: 1,
        lines: state.lines.map((l) => (l.id === action.id ? { ...l, quantity: Math.min(MAX_QTY, Math.floor(action.quantity)) } : l)),
        updatedAt: now,
      };
    }
    case "replace": {
      const newId = lineKey(action.line);
      const others = state.lines.filter((l) => l.id !== action.id);
      const merge = others.find((l) => l.id === newId);
      const lines = merge
        ? others.map((l) => (l.id === newId ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + action.line.quantity) } : l))
        : state.lines.map((l) => (l.id === action.id ? { ...action.line, id: newId } : l));
      return { version: 1, lines, updatedAt: now };
    }
  }
}

/** Display price of a line given the current menu, or null when it can no longer be ordered. */
export function displayUnitPrice(product: MenuProduct | undefined, line: LineSelection): number | null {
  if (!product || !product.isAvailable || product.outOfStock) return null;
  let base = product.basePriceCents;
  if (product.variants.length > 0) {
    const variant = product.variants.find((v) => v.key === line.variantKey);
    if (!variant || !variant.isAvailable) return null;
    base = variant.priceCents;
  }
  let delta = 0;
  for (const [optionKey, values] of Object.entries(line.options ?? {})) {
    const option = product.options.find((o) => o.key === optionKey);
    if (!option) return null;
    for (const v of values) {
      const value = option.values.find((x) => x.key === v);
      if (!value || !value.isAvailable) return null;
      delta += value.priceDeltaCents;
    }
  }
  return base + delta;
}

export function parseStoredCart(raw: string | null): CartState {
  if (!raw) return EMPTY_CART;
  try {
    const parsed = JSON.parse(raw) as CartState;
    if (parsed?.version !== 1 || !Array.isArray(parsed.lines)) return EMPTY_CART;
    const lines = parsed.lines
      .filter((l) => typeof l?.productSlug === "string" && Number.isInteger(l.quantity) && l.quantity > 0)
      .slice(0, 30);
    return { version: 1, lines, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch {
    return EMPTY_CART;
  }
}
