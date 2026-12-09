import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, dictionaries, isLocale, LOCALE_COOKIE, translate, type Locale, type MessageKey } from "./index";

/** Locale from the explicit cookie, else Accept-Language (fr default). */
export async function getLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  const accept = (await headers()).get("accept-language") ?? "";
  const first = accept.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return first === "en" ? "en" : DEFAULT_LOCALE;
}

export async function getTranslator() {
  const locale = await getLocale();
  return { locale, messages: dictionaries[locale], t: (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars) };
}
