/**
 * Order lifecycle. The backend is the only place transitions happen.
 *
 *   PENDING_PAYMENT ──(stripe webhook: succeeded)──▶ PAID
 *   PAID ─▶ ACCEPTED ─▶ PREPARING ─▶ READY ─▶ COMPLETED          (staff)
 *   PENDING_PAYMENT ─▶ CANCELLED | EXPIRED                       (stripe / system)
 *   PAID | ACCEPTED | PREPARING | READY ─▶ CANCELLED              (admin, with refund)
 */

export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type TransitionActor = "stripe" | "system" | "staff" | "manager";

type Rule = { to: OrderStatus; actors: TransitionActor[] };

const RULES: Record<OrderStatus, Rule[]> = {
  PENDING_PAYMENT: [
    { to: "PAID", actors: ["stripe"] },
    { to: "CANCELLED", actors: ["stripe", "system", "manager"] },
    { to: "EXPIRED", actors: ["system"] },
  ],
  PAID: [
    { to: "ACCEPTED", actors: ["staff", "manager"] },
    { to: "CANCELLED", actors: ["manager"] },
  ],
  ACCEPTED: [
    { to: "PREPARING", actors: ["staff", "manager"] },
    { to: "CANCELLED", actors: ["manager"] },
  ],
  PREPARING: [
    { to: "READY", actors: ["staff", "manager"] },
    { to: "CANCELLED", actors: ["manager"] },
  ],
  READY: [
    { to: "COMPLETED", actors: ["staff", "manager"] },
    { to: "CANCELLED", actors: ["manager"] },
  ],
  COMPLETED: [],
  CANCELLED: [],
  // A payment can still succeed on Stripe after the local order expired; the webhook
  // then revives it as PAID and flags it for attention instead of losing the payment.
  EXPIRED: [{ to: "PAID", actors: ["stripe"] }],
};

export class TransitionError extends Error {
  constructor(
    public readonly from: OrderStatus,
    public readonly to: OrderStatus,
    public readonly actor: TransitionActor,
  ) {
    super(`Transition ${from} → ${to} not allowed for ${actor}`);
    this.name = "TransitionError";
  }
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: TransitionActor): boolean {
  return RULES[from].some((r) => r.to === to && r.actors.includes(actor));
}

export function assertTransition(from: OrderStatus, to: OrderStatus, actor: TransitionActor): void {
  if (!canTransition(from, to, actor)) throw new TransitionError(from, to, actor);
}

export function allowedNextStatuses(from: OrderStatus, actor: TransitionActor): OrderStatus[] {
  return RULES[from].filter((r) => r.actors.includes(actor)).map((r) => r.to);
}

export const KITCHEN_COLUMNS = ["PAID", "ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const satisfies readonly OrderStatus[];

/** Timestamp column written when an order enters a status. */
export const STATUS_TIMESTAMP: Partial<Record<OrderStatus, "paidAt" | "acceptedAt" | "preparingAt" | "readyAt" | "completedAt" | "cancelledAt">> = {
  PAID: "paidAt",
  ACCEPTED: "acceptedAt",
  PREPARING: "preparingAt",
  READY: "readyAt",
  COMPLETED: "completedAt",
  CANCELLED: "cancelledAt",
};

export function isActiveKitchenStatus(status: OrderStatus): boolean {
  return status === "PAID" || status === "ACCEPTED" || status === "PREPARING" || status === "READY";
}
