/** Europe/Paris calendar helpers. Storage is UTC; business days and display use Paris time. */

export const BUSINESS_TZ = "Europe/Paris";

type Parts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number };

const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function parisParts(date: Date): Parts {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const get = (type: string) => fmt.formatToParts(date).find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    weekday: WEEKDAY[get("weekday")] ?? 1,
  };
}

/** The Paris calendar day as a UTC-midnight Date, suitable for a Postgres DATE column. */
export function parisServiceDate(date: Date = new Date()): Date {
  const p = parisParts(date);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

export function serviceDateKey(date: Date = new Date()): string {
  return parisServiceDate(date).toISOString().slice(0, 10);
}

export type DayHours = { weekday: number; opensAt: string; closesAt: string; closed?: boolean };

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Whether `date` falls inside the opening window for its Paris weekday. Closing time is exclusive. */
export function isOpenAt(hours: DayHours[], date: Date = new Date()): boolean {
  const p = parisParts(date);
  const today = hours.find((h) => h.weekday === p.weekday);
  if (!today || today.closed) return false;
  const now = p.hour * 60 + p.minute;
  return now >= toMinutes(today.opensAt) && now < toMinutes(today.closesAt);
}

export function formatParisTime(date: Date, locale: "fr" | "en" = "fr"): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: BUSINESS_TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatParisDateTime(date: Date, locale: "fr" | "en" = "fr"): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: BUSINESS_TZ,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
