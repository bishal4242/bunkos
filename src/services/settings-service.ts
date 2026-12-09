import "server-only";
import { prisma } from "@/lib/database/prisma";
import { isOpenAt, type DayHours } from "@/lib/time";

export async function getSettings() {
  return prisma.businessSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

export async function getHours(): Promise<{ shop: DayHours[]; kitchen: DayHours[] }> {
  const rows = await prisma.openingHours.findMany({ orderBy: [{ scope: "asc" }, { weekday: "asc" }] });
  const pick = (scope: "SHOP" | "KITCHEN") =>
    rows.filter((r) => r.scope === scope).map((r) => ({ weekday: r.weekday, opensAt: r.opensAt, closesAt: r.closesAt, closed: r.closed }));
  return { shop: pick("SHOP"), kitchen: pick("KITCHEN") };
}

export async function getServiceState(now = new Date()) {
  const [settings, hours] = await Promise.all([getSettings(), getHours()]);
  return {
    settings,
    hours,
    shopOpen: isOpenAt(hours.shop, now),
    kitchenOpen: isOpenAt(hours.kitchen, now),
  };
}
