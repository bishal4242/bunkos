import { describe, expect, it } from "vitest";
import { defaultSelection, priceCart, priceLine, PricingError } from "@/features/menu/pricing";
import { breakfastBliss, icedMatcha, product } from "../helpers/fixtures";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as PricingError).code;
  }
  return "NO_ERROR";
};

describe("priceLine", () => {
  it("prices a plain product from the database price", () => {
    const line = priceLine(product(), { productSlug: "latte", quantity: 2 });
    expect(line.unitPriceCents).toBe(500);
    expect(line.lineTotalCents).toBe(1000);
    expect(line.options).toEqual([]);
  });

  it("adds every selected supplement (plant milk +0,50, extra shot +0,50, syrup +0,25)", () => {
    const line = priceLine(product(), {
      productSlug: "latte",
      quantity: 3,
      options: { "plant-milk": ["plant-milk"], "extra-shot": ["extra-shot"], syrup: ["syrup"] },
    });
    expect(line.unitPriceCents).toBe(625);
    expect(line.lineTotalCents).toBe(1875);
    expect(line.options.map((o) => o.valueKey)).toEqual(["plant-milk", "extra-shot", "syrup"]);
  });

  it("uses the variant price instead of the base price", () => {
    expect(priceLine(icedMatcha(), { productSlug: "iced-matcha", variantKey: "coco", quantity: 1 }).unitPriceCents).toBe(650);
    expect(priceLine(icedMatcha(), { productSlug: "iced-matcha", variantKey: "original", quantity: 1 }).unitPriceCents).toBe(550);
  });

  it("requires a variant when the product has variants", () => {
    expect(code(() => priceLine(icedMatcha(), { productSlug: "iced-matcha", quantity: 1 }))).toBe("VARIANT_REQUIRED");
  });

  it("rejects unavailable and unknown variants", () => {
    expect(code(() => priceLine(icedMatcha(), { productSlug: "iced-matcha", variantKey: "mangue", quantity: 1 }))).toBe("VARIANT_UNAVAILABLE");
    expect(code(() => priceLine(icedMatcha(), { productSlug: "iced-matcha", variantKey: "vanille", quantity: 1 }))).toBe("VARIANT_NOT_FOUND");
    expect(code(() => priceLine(product(), { productSlug: "latte", variantKey: "large", quantity: 1 }))).toBe("VARIANT_NOT_FOUND");
  });

  it("enforces required option groups and single selection", () => {
    expect(code(() => priceLine(breakfastBliss(), { productSlug: "breakfast-bliss", quantity: 1 }))).toBe("OPTION_REQUIRED");
    expect(
      code(() => priceLine(breakfastBliss(), { productSlug: "breakfast-bliss", quantity: 1, options: { toast: ["saumon", "avocat"] } })),
    ).toBe("TOO_MANY_OPTION_VALUES");
    const ok = priceLine(breakfastBliss(), {
      productSlug: "breakfast-bliss",
      quantity: 1,
      options: { toast: ["avocat"], "orange-juice": ["orange-juice"] },
    });
    expect(ok.unitPriceCents).toBe(2000);
  });

  it("rejects unknown option groups and values (no client-invented supplements)", () => {
    expect(code(() => priceLine(product(), { productSlug: "latte", quantity: 1, options: { gold: ["leaf"] } }))).toBe("UNKNOWN_OPTION");
    expect(code(() => priceLine(product(), { productSlug: "latte", quantity: 1, options: { syrup: ["caramel"] } }))).toBe("UNKNOWN_OPTION_VALUE");
    expect(code(() => priceLine(product(), { productSlug: "latte", quantity: 1, options: { syrup: ["syrup", "syrup"] } }))).toBe(
      "DUPLICATE_OPTION_VALUE",
    );
  });

  it("rejects a supplement that has been switched off", () => {
    const p = product();
    p.options[0]!.values[0]!.isAvailable = false;
    expect(code(() => priceLine(p, { productSlug: "latte", quantity: 1, options: { "plant-milk": ["plant-milk"] } }))).toBe("OPTION_VALUE_UNAVAILABLE");
  });

  it("rejects unpublished, unavailable and out-of-stock products", () => {
    expect(code(() => priceLine(product({ status: "PENDING_APPROVAL" }), { productSlug: "latte", quantity: 1 }))).toBe("PRODUCT_NOT_FOUND");
    expect(code(() => priceLine(product({ isAvailable: false }), { productSlug: "latte", quantity: 1 }))).toBe("PRODUCT_UNAVAILABLE");
    expect(code(() => priceLine(product({ outOfStock: true }), { productSlug: "latte", quantity: 1 }))).toBe("PRODUCT_UNAVAILABLE");
    expect(code(() => priceLine(undefined, { productSlug: "latte", quantity: 1 }))).toBe("PRODUCT_NOT_FOUND");
  });

  it("rejects invalid quantities", () => {
    for (const q of [0, -1, 1.5, 21, Number.NaN]) {
      expect(code(() => priceLine(product(), { productSlug: "latte", quantity: q }))).toBe("INVALID_QUANTITY");
    }
  });
});

describe("priceCart", () => {
  it("rejects empty and oversized carts", () => {
    const map = new Map([["latte", product()]]);
    expect(code(() => priceCart(map, []))).toBe("EMPTY_ORDER");
    expect(code(() => priceCart(map, Array.from({ length: 31 }, () => ({ productSlug: "latte", quantity: 1 }))))).toBe("TOO_MANY_LINES");
  });
});

describe("defaultSelection", () => {
  it("preselects default variant and default values", () => {
    expect(defaultSelection(icedMatcha()).variantKey).toBe("original");
    expect(defaultSelection(breakfastBliss()).options).toEqual({ toast: ["saumon"] });
  });
});
