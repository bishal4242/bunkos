"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE } from "./index";

/** Language switch. A preference cookie (strictly necessary, no consent needed). */
export async function setLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
}
