import { en } from "./messages/en";
import { fr, type Messages } from "./messages/fr";

export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "buna_locale";

export const dictionaries: Record<Locale, Messages> = { fr, en };

export function isLocale(value: unknown): value is Locale {
  return value === "fr" || value === "en";
}

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : T[K] extends readonly string[] ? never : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;

/** Typed lookup with {placeholder} interpolation. Unknown keys fall back to French, then the key. */
export function translate(locale: Locale, key: MessageKey | string, vars?: Record<string, string | number>): string {
  const lookup = (dict: Messages) => key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), dict);
  const raw = lookup(dictionaries[locale]) ?? lookup(fr);
  const text = typeof raw === "string" ? raw : key;
  return vars ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`)) : text;
}
