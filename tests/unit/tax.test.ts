import { describe, expect, it } from "vitest";
import { computeTotals, vatIncludedIn } from "@/features/orders/tax";

describe("vatIncludedIn (TTC prices)", () => {
  it("extracts 10 % VAT from a VAT-inclusive price", () => {
    expect(vatIncludedIn(1100, 1000)).toBe(100);
    expect(vatIncludedIn(500, 1000)).toBe(45); // 45.45 → 45
    expect(vatIncludedIn(550, 1000)).toBe(50);
  });

  it("handles 5.5 % and 20 %", () => {
    expect(vatIncludedIn(1055, 550)).toBe(55);
    expect(vatIncludedIn(1200, 2000)).toBe(200);
  });

  it("rounds half up", () => {
    // 1155 * 0.1 / 1.1 = 105.0 ; 16 * 1000/11000 = 1.4545 → 1 ; 17 → 1.545 → 2
    expect(vatIncludedIn(16, 1000)).toBe(1);
    expect(vatIncludedIn(17, 1000)).toBe(2);
  });

  it("returns 0 for zero rate and zero amount", () => {
    expect(vatIncludedIn(0, 1000)).toBe(0);
    expect(vatIncludedIn(999, 0)).toBe(0);
  });

  it("rejects invalid input", () => {
    expect(() => vatIncludedIn(-1, 1000)).toThrow(RangeError);
    expect(() => vatIncludedIn(1.5, 1000)).toThrow(RangeError);
    expect(() => vatIncludedIn(100, 10_001)).toThrow(RangeError);
  });
});

describe("computeTotals", () => {
  it("groups lines by rate and keeps total = sum of TTC lines", () => {
    const totals = computeTotals([
      { lineTotalCents: 500, vatRateBps: 1000 },
      { lineTotalCents: 450, vatRateBps: 1000 },
      { lineTotalCents: 250, vatRateBps: 550 },
    ]);
    expect(totals.subtotalCents).toBe(1200);
    expect(totals.totalCents).toBe(1200);
    expect(totals.buckets).toEqual([
      { rateBps: 550, grossCents: 250, vatCents: 13, netCents: 237 },
      { rateBps: 1000, grossCents: 950, vatCents: 86, netCents: 864 },
    ]);
    expect(totals.vatCents).toBe(99);
  });

  it("computes VAT per rate bucket, not per line (no rounding drift)", () => {
    const lines = Array.from({ length: 10 }, () => ({ lineTotalCents: 16, vatRateBps: 1000 }));
    expect(computeTotals(lines).vatCents).toBe(15); // 160/11 = 14.54 → 15, versus 10 × 1 = 10 per line
  });
});
