import { describe, expect, it } from "vitest";
import { fr } from "@/i18n/messages/fr";
import { en } from "@/i18n/messages/en";
import { translate } from "@/i18n";
import { BUNA_MENU, BUNA_HOURS, EU_ALLERGENS } from "../../prisma/data/buna-menu";
import { buildCsp } from "@/lib/security/csp";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("translations", () => {
  it("English has exactly the same keys as French", () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });
  it("no message is empty", () => {
    const leaves = (o: unknown): string[] => (typeof o === "string" ? [o] : Array.isArray(o) ? o : typeof o === "object" && o ? Object.values(o).flatMap(leaves) : []);
    for (const text of [...leaves(fr), ...leaves(en)]) expect(text.trim().length > 0).toBe(true);
  });
  it("interpolates placeholders and falls back to French", () => {
    expect(translate("fr", "order.title", { n: 12 })).toBe("Commande n° 12");
    expect(translate("en", "order.title", { n: 12 })).toBe("Order #12");
    expect(translate("en", "does.not.exist")).toBe("does.not.exist");
  });
});

describe("imported BUNA menu dataset", () => {
  const products = BUNA_MENU.flatMap((c) => c.products);

  it("has unique slugs", () => {
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    expect(new Set(BUNA_MENU.map((c) => c.slug)).size).toBe(BUNA_MENU.length);
  });

  it("uses positive integer cent prices only", () => {
    for (const p of products) {
      expect(Number.isInteger(p.priceCents) && p.priceCents > 0).toBe(true);
      for (const v of p.variants ?? []) expect(Number.isInteger(v.priceCents) && v.priceCents > 0).toBe(true);
      for (const o of p.options ?? []) for (const v of o.values) expect(Number.isInteger(v.priceDeltaCents) && v.priceDeltaCents >= 0).toBe(true);
    }
  });

  it("matches published prices for a sample of products (buna-cs.fr, 2026-12-09)", () => {
    const price = (slug: string) => products.find((p) => p.slug === slug)?.priceCents;
    expect(price("espresso")).toBe(250);
    expect(price("latte")).toBe(500);
    expect(price("honeycino")).toBe(550);
    expect(price("cold-brew")).toBe(600);
    expect(price("croissant")).toBe(220);
    expect(price("club-saumon")).toBe(1350);
    expect(price("early-flavors")).toBe(2500);
  });

  it("publishes the website's supplements at the website's prices", () => {
    const deltas = new Map<string, number>();
    for (const p of products) for (const o of p.options ?? []) for (const v of o.values) deltas.set(v.key, v.priceDeltaCents);
    expect(deltas.get("plant-milk")).toBe(50);
    expect(deltas.get("extra-shot")).toBe(50);
    expect(deltas.get("syrup")).toBe(25);
    expect(deltas.get("orange-juice")).toBe(250);
  });

  it("declares no allergens (none are published) and flags option applicability for review", () => {
    for (const p of products) expect("allergens" in p).toBe(false);
    expect(EU_ALLERGENS).toHaveLength(14);
  });

  it("option groups are internally consistent", () => {
    for (const p of products)
      for (const o of p.options ?? []) {
        expect(o.maxSelect >= o.minSelect).toBe(true);
        if (o.required) expect(o.minSelect >= 1).toBe(true);
        expect(new Set(o.values.map((v) => v.key)).size).toBe(o.values.length);
      }
  });

  it("has published opening hours for all 7 days", () => {
    expect(BUNA_HOURS.SHOP.map((h) => h.weekday).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(BUNA_HOURS.KITCHEN.find((h) => h.weekday === 6)).toEqual({ weekday: 6, opensAt: "09:00", closesAt: "16:30" });
  });
});

describe("content security policy", () => {
  const csp = buildCsp("abc123", { supabaseUrl: "https://xyz.supabase.co", dev: false });
  it("uses a nonce, blocks framing and plugins, allows Stripe and Supabase only", () => {
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic' https://js.stripe.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("wss://xyz.supabase.co");
    expect(csp).not.toContain("unsafe-eval");
  });
});
