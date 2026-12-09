/** Estimated ready time: base minutes + per-item minutes + queue load. Pure and deterministic. */
export function estimateReadyAt(input: {
  now: Date;
  type: "DINE_IN" | "TAKEAWAY";
  itemCount: number;
  activeOrdersAhead: number;
  settings: { dineInPrepMinutes: number; takeawayPrepMinutes: number; perItemPrepMinutes: number };
}): Date {
  const base = input.type === "DINE_IN" ? input.settings.dineInPrepMinutes : input.settings.takeawayPrepMinutes;
  const items = Math.max(0, input.itemCount - 1) * input.settings.perItemPrepMinutes;
  // Each order already in progress adds half the base time (one person working through a queue).
  const queue = Math.ceil(input.activeOrdersAhead * (base / 2));
  const minutes = Math.min(90, base + items + queue);
  return new Date(input.now.getTime() + minutes * 60_000);
}

/** Customer-facing collection number for takeaway, e.g. 7 → "A007". Letters rotate per 1000. */
export function formatCollectionNumber(n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("collection number must be a positive integer");
  const letter = String.fromCharCode(65 + (Math.floor((n - 1) / 999) % 26));
  const num = ((n - 1) % 999) + 1;
  return `${letter}${String(num).padStart(3, "0")}`;
}
