import "server-only";
import { cookies } from "next/headers";

/**
 * Session cookies: httpOnly, Secure, SameSite=Lax, host-only.
 * The __Host- prefix (enforced by browsers: Secure, Path=/, no Domain) is used outside local dev.
 */
const prefix = process.env.NODE_ENV === "production" ? "__Host-" : "";

export const COOKIE = {
  table: `${prefix}buna_table`,
  network: `${prefix}buna_net`,
} as const;

export async function setSessionCookie(name: string, value: string, maxAgeSec: number): Promise<void> {
  const store = await cookies();
  store.set(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSec,
  });
}

export async function readCookie(name: string): Promise<string | undefined> {
  return (await cookies()).get(name)?.value;
}

export async function clearCookie(name: string): Promise<void> {
  (await cookies()).delete(name);
}
