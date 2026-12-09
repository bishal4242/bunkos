/**
 * VAT for tax-inclusive (TTC) prices, as displayed in French cafés.
 * Rates are in basis points: 1000 = 10 %, 550 = 5.5 %, 2000 = 20 %.
 * VAT is extracted per rate on the rate's gross total (not per line) to avoid
 * accumulated rounding error; rounding is half-up on integer cents.
 * The applicable rates must be confirmed by BUNA management / accountant.
 */

export type TaxableLine = { lineTotalCents: number; vatRateBps: number };

export type VatBucket = { rateBps: number; grossCents: number; vatCents: number; netCents: number };

export type Totals = { subtotalCents: number; vatCents: number; totalCents: number; buckets: VatBucket[] };

export function vatIncludedIn(grossCents: number, rateBps: number): number {
  if (!Number.isInteger(grossCents) || grossCents < 0) throw new RangeError("grossCents must be a non-negative integer");
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) throw new RangeError("rateBps out of range");
  // vat = gross * r / (1 + r), computed in integers with half-up rounding.
  const numerator = grossCents * rateBps;
  const denominator = 10_000 + rateBps;
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

export function computeTotals(lines: TaxableLine[]): Totals {
  const byRate = new Map<number, number>();
  for (const line of lines) byRate.set(line.vatRateBps, (byRate.get(line.vatRateBps) ?? 0) + line.lineTotalCents);
  const buckets = [...byRate.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rateBps, grossCents]) => {
      const vatCents = vatIncludedIn(grossCents, rateBps);
      return { rateBps, grossCents, vatCents, netCents: grossCents - vatCents };
    });
  const subtotalCents = buckets.reduce((s, b) => s + b.grossCents, 0);
  const vatCents = buckets.reduce((s, b) => s + b.vatCents, 0);
  return { subtotalCents, vatCents, totalCents: subtotalCents, buckets };
}

export function formatRate(rateBps: number): string {
  return `${(rateBps / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
}
