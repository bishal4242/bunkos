import { describe, expect, it } from "vitest";
import { canAssignRole, canRevokeAccess, hasPermission, requiresMfa } from "@/lib/auth/permissions";
import { createOrderSchema, kitchenTransitionSchema, refundSchema } from "@/lib/validation/schemas";

describe("role-based access", () => {
  it("employees cannot refund, cancel, edit menu, or view payments", () => {
    for (const p of ["refunds:create", "orders:cancel", "menu:manage", "payments:view", "employees:manage", "settings:manage"] as const) {
      expect(hasPermission("EMPLOYEE", p)).toBe(false);
    }
    expect(hasPermission("EMPLOYEE", "orders:advance")).toBe(true);
  });

  it("only the owner manages business settings", () => {
    expect(hasPermission("ADMIN", "settings:manage")).toBe(false);
    expect(hasPermission("OWNER", "settings:manage")).toBe(true);
  });

  it("requires MFA for privileged roles", () => {
    expect(requiresMfa("OWNER")).toBe(true);
    expect(requiresMfa("ADMIN")).toBe(true);
    expect(requiresMfa("EMPLOYEE")).toBe(false);
  });

  it("prevents privilege escalation", () => {
    const admin = { role: "ADMIN" as const, userId: "a" };
    const owner = { role: "OWNER" as const, userId: "o" };
    const employee = { role: "EMPLOYEE" as const, userId: "e" };
    expect(canAssignRole(admin, { userId: "a", currentRole: "ADMIN" }, "OWNER")).toBe(false); // self
    expect(canAssignRole(admin, { userId: "x", currentRole: null }, "ADMIN")).toBe(false);
    expect(canAssignRole(admin, { userId: "x", currentRole: "ADMIN" }, "EMPLOYEE")).toBe(false); // demote a peer
    expect(canAssignRole(admin, { userId: "x", currentRole: null }, "EMPLOYEE")).toBe(true);
    expect(canAssignRole(employee, { userId: "x", currentRole: null }, "EMPLOYEE")).toBe(false);
    expect(canAssignRole(owner, { userId: "x", currentRole: "EMPLOYEE" }, "ADMIN")).toBe(true);
    expect(canRevokeAccess(admin, { userId: "o", role: "OWNER" })).toBe(false);
    expect(canRevokeAccess(owner, { userId: "o", role: "OWNER" })).toBe(false); // cannot lock yourself out
  });
});

describe("payment tampering at the API boundary", () => {
  const line = { productSlug: "latte", quantity: 1 };

  it("rejects client-supplied prices, totals, table ids or statuses", () => {
    for (const extra of [{ totalCents: 1 }, { tableId: "00000000-0000-4000-8000-000000000001" }, { status: "PAID" }, { priceCents: 1 }]) {
      expect(createOrderSchema.safeParse({ type: "TAKEAWAY", lines: [line], ...extra }).success).toBe(false);
    }
    expect(createOrderSchema.safeParse({ type: "TAKEAWAY", lines: [{ ...line, unitPriceCents: 1 }] }).success).toBe(false);
  });

  it("accepts a well-formed order", () => {
    expect(createOrderSchema.safeParse({ type: "DINE_IN", lines: [line, { productSlug: "iced-matcha", variantKey: "coco", quantity: 2 }] }).success).toBe(true);
  });

  it("rejects injection-style identifiers", () => {
    expect(createOrderSchema.safeParse({ type: "TAKEAWAY", lines: [{ productSlug: "latte'; DROP TABLE \"Order\";--", quantity: 1 }] }).success).toBe(false);
  });

  it("staff cannot set PAID or CANCELLED through the kitchen endpoint", () => {
    expect(kitchenTransitionSchema.safeParse({ to: "PAID" }).success).toBe(false);
    expect(kitchenTransitionSchema.safeParse({ to: "CANCELLED" }).success).toBe(false);
    expect(kitchenTransitionSchema.safeParse({ to: "READY" }).success).toBe(true);
  });

  it("refund amounts must be positive integer cents", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(refundSchema.safeParse({ paymentId: id, amountCents: -100, reason: "test" }).success).toBe(false);
    expect(refundSchema.safeParse({ paymentId: id, amountCents: 1.5, reason: "test" }).success).toBe(false);
    expect(refundSchema.safeParse({ paymentId: id, amountCents: 150, reason: "Produit indisponible" }).success).toBe(true);
  });
});
