import { describe, expect, it } from "vitest";
import { allowedNextStatuses, assertTransition, canTransition, ORDER_STATUSES, TransitionError } from "@/features/orders/state-machine";
import { estimateReadyAt, formatCollectionNumber } from "@/features/orders/estimate";

describe("order state machine", () => {
  it("follows the kitchen happy path for staff", () => {
    expect(canTransition("PAID", "ACCEPTED", "staff")).toBe(true);
    expect(canTransition("ACCEPTED", "PREPARING", "staff")).toBe(true);
    expect(canTransition("PREPARING", "READY", "staff")).toBe(true);
    expect(canTransition("READY", "COMPLETED", "staff")).toBe(true);
  });

  it("only Stripe can mark an order paid", () => {
    for (const actor of ["staff", "manager", "system"] as const) expect(canTransition("PENDING_PAYMENT", "PAID", actor)).toBe(false);
    expect(canTransition("PENDING_PAYMENT", "PAID", "stripe")).toBe(true);
  });

  it("staff cannot touch unpaid orders, skip steps or move backwards", () => {
    expect(canTransition("PENDING_PAYMENT", "ACCEPTED", "staff")).toBe(false);
    expect(canTransition("PAID", "READY", "staff")).toBe(false);
    expect(canTransition("READY", "PREPARING", "staff")).toBe(false);
    expect(canTransition("COMPLETED", "READY", "manager")).toBe(false);
  });

  it("only managers cancel paid orders", () => {
    expect(canTransition("PREPARING", "CANCELLED", "staff")).toBe(false);
    expect(canTransition("PREPARING", "CANCELLED", "manager")).toBe(true);
  });

  it("terminal states have no exits (except an expired order revived by a late Stripe success)", () => {
    for (const actor of ["staff", "manager", "system", "stripe"] as const) {
      expect(allowedNextStatuses("COMPLETED", actor)).toEqual([]);
      expect(allowedNextStatuses("CANCELLED", actor)).toEqual([]);
    }
    expect(allowedNextStatuses("EXPIRED", "stripe")).toEqual(["PAID"]);
    expect(allowedNextStatuses("EXPIRED", "staff")).toEqual([]);
  });

  it("assertTransition throws a typed error", () => {
    expect(() => assertTransition("PAID", "COMPLETED", "staff")).toThrow(TransitionError);
  });

  it("every status has a rule entry", () => {
    for (const s of ORDER_STATUSES) expect(Array.isArray(allowedNextStatuses(s, "manager"))).toBe(true);
  });
});

describe("collection numbers", () => {
  it("formats daily sequence numbers", () => {
    expect(formatCollectionNumber(1)).toBe("A001");
    expect(formatCollectionNumber(42)).toBe("A042");
    expect(formatCollectionNumber(999)).toBe("A999");
    expect(formatCollectionNumber(1000)).toBe("B001");
  });

  it("produces unique labels for the first 25 974 numbers of a day", () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 999 * 26; n++) seen.add(formatCollectionNumber(n));
    expect(seen.size).toBe(999 * 26);
  });

  it("rejects invalid input", () => {
    expect(() => formatCollectionNumber(0)).toThrow();
    expect(() => formatCollectionNumber(1.2)).toThrow();
  });
});

describe("estimateReadyAt", () => {
  const settings = { dineInPrepMinutes: 8, takeawayPrepMinutes: 6, perItemPrepMinutes: 2 };
  const now = new Date("2026-12-09T10:00:00Z");
  it("adds base, per-item and queue time", () => {
    const at = estimateReadyAt({ now, type: "TAKEAWAY", itemCount: 3, activeOrdersAhead: 2, settings });
    expect((at.getTime() - now.getTime()) / 60_000).toBe(6 + 4 + 6);
  });
  it("caps at 90 minutes", () => {
    const at = estimateReadyAt({ now, type: "DINE_IN", itemCount: 50, activeOrdersAhead: 50, settings });
    expect((at.getTime() - now.getTime()) / 60_000).toBe(90);
  });
});
