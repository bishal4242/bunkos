/**
 * Orders placed from this browser (no customer accounts). Stores the order id and the
 * access token needed to read it; nothing else. Cleared by the browser like any site data.
 */
export type StoredOrder = { id: string; token: string; number: number; createdAt: string };

const KEY = "buna.orders.v1";
const MAX = 20;

export function readStoredOrders(): StoredOrder[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as StoredOrder[]) : [];
    return Array.isArray(list) ? list.filter((o) => typeof o?.id === "string" && typeof o?.token === "string") : [];
  } catch {
    return [];
  }
}

export function rememberOrder(order: StoredOrder): void {
  try {
    const rest = readStoredOrders().filter((o) => o.id !== order.id);
    window.localStorage.setItem(KEY, JSON.stringify([order, ...rest].slice(0, MAX)));
  } catch {
    /* ignore */
  }
}

export function tokenFor(orderId: string): string | null {
  return readStoredOrders().find((o) => o.id === orderId)?.token ?? null;
}

/** Stable per checkout attempt, so retries reuse the same server order. */
export function checkoutAttemptKey(cartFingerprint: string): string {
  const k = `buna.checkout.${cartFingerprint}`;
  try {
    const existing = window.sessionStorage.getItem(k);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    window.sessionStorage.setItem(k, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

export function clearCheckoutAttempt(cartFingerprint: string): void {
  try {
    window.sessionStorage.removeItem(`buna.checkout.${cartFingerprint}`);
  } catch {
    /* ignore */
  }
}
