import "server-only";
import type { Tx } from "@/lib/database/prisma";

/**
 * Atomic per-day sequence (order numbers, takeaway collection numbers).
 * A single INSERT … ON CONFLICT DO UPDATE takes a row lock, so concurrent transactions
 * receive distinct values; the unique (serviceDate, number) constraints on Order are the
 * second line of defence. Must run inside the transaction that writes the order.
 */
export async function nextDailyValue(tx: Tx, serviceDate: Date, kind: "order" | "collection"): Promise<number> {
  const day = serviceDate.toISOString().slice(0, 10);
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "DailyCounter" ("serviceDate", "kind", "value")
    VALUES (${day}::date, ${kind}, 1)
    ON CONFLICT ("serviceDate", "kind") DO UPDATE SET "value" = "DailyCounter"."value" + 1
    RETURNING "value"`;
  const value = rows[0]?.value;
  if (typeof value !== "number") throw new Error("Daily counter did not return a value");
  return value;
}
