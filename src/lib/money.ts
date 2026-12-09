/** EUR formatting. Amounts are always integer cents. */

const formatters = {
  fr: new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }),
  en: new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }),
};

export function formatEur(cents: number, locale: "fr" | "en" = "fr"): string {
  return formatters[locale].format(cents / 100);
}

export function formatDelta(cents: number, locale: "fr" | "en" = "fr"): string {
  if (cents === 0) return locale === "fr" ? "inclus" : "included";
  return `${cents > 0 ? "+" : "−"}${formatEur(Math.abs(cents), locale)}`;
}

/** Parse a user-entered euro amount ("4,50", "4.5", "4") into integer cents. Returns null when invalid. */
export function parseEuroToCents(input: string): number | null {
  const normalized = input.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
