"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { cartReducer, displayUnitPrice, EMPTY_CART, parseStoredCart, type CartAction, type CartLine, type CartState } from "@/features/cart/cart-model";
import { computeTotals } from "@/features/orders/tax";
import type { MenuProduct } from "@/features/menu/types";

const STORAGE_KEY = "buna.cart.v1";
const MODE_KEY = "buna.mode.v1";

export type OrderMode = "DINE_IN" | "TAKEAWAY";

export type PricedCartLine = CartLine & { product: MenuProduct | undefined; unitPriceCents: number | null };

type CartValue = {
  state: CartState;
  dispatch: (action: CartAction) => void;
  lines: PricedCartLine[];
  count: number;
  totals: { subtotalCents: number; vatCents: number; totalCents: number };
  hasUnavailable: boolean;
  mode: OrderMode | null;
  setMode: (mode: OrderMode) => void;
  products: Map<string, MenuProduct>;
  hydrated: boolean;
};

const CartContext = createContext<CartValue | null>(null);

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode or storage full: cart stays in memory */
  }
}

/**
 * Cart state persisted in localStorage (survives refresh, no account). Display prices are
 * computed from the current menu; the server re-prices everything at order creation.
 */
export function CartProvider({ products: productList, children }: { products: MenuProduct[]; children: React.ReactNode }) {
  const [state, rawDispatch] = useReducer((s: CartState, a: CartAction) => cartReducer(s, a), EMPTY_CART);
  const [mode, setModeState] = useState<OrderMode | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const products = useMemo(() => new Map(productList.map((p) => [p.slug, p])), [productList]);

  useEffect(() => {
    rawDispatch({ type: "hydrate", state: parseStoredCart(safeGet(STORAGE_KEY)) });
    const m = safeGet(MODE_KEY);
    if (m === "DINE_IN" || m === "TAKEAWAY") setModeState(m);
    setHydrated(true);
    // Keep several tabs in sync.
    const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && rawDispatch({ type: "hydrate", state: parseStoredCart(e.newValue) });
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (hydrated) safeSet(STORAGE_KEY, JSON.stringify(state));
  }, [state, hydrated]);

  const setMode = useCallback((m: OrderMode) => {
    setModeState(m);
    safeSet(MODE_KEY, m);
  }, []);

  const value = useMemo<CartValue>(() => {
    const lines = state.lines.map((l) => {
      const product = products.get(l.productSlug);
      return { ...l, product, unitPriceCents: displayUnitPrice(product, l) };
    });
    const priced = lines.filter((l) => l.unitPriceCents !== null);
    const totals = computeTotals(priced.map((l) => ({ lineTotalCents: (l.unitPriceCents ?? 0) * l.quantity, vatRateBps: l.product?.vatRateBps ?? 1000 })));
    return {
      state,
      dispatch: rawDispatch,
      lines,
      count: state.lines.reduce((s, l) => s + l.quantity, 0),
      totals,
      hasUnavailable: lines.some((l) => l.unitPriceCents === null),
      mode,
      setMode,
      products,
      hydrated,
    };
  }, [state, products, mode, setMode, hydrated]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
