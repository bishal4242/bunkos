import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for the admin MFA test account. */
export function totp(base32Secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of base32Secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

export async function staffLogin(page: Page, email: string, password: string, totpSecret?: string) {
  await page.goto("/staff/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  if (totpSecret) {
    await page.getByLabel("Code").fill(totp(totpSecret));
    await page.getByRole("button", { name: "Vérifier" }).click();
  }
}

/** Fills Stripe's Payment Element (test mode) inside its iframe. */
export async function fillStripeCard(page: Page, number: string) {
  const frame = page.frameLocator('iframe[title*="Secure payment input frame"], iframe[name^="__privateStripeFrame"]').first();
  await frame.getByPlaceholder("1234 1234 1234 1234").fill(number);
  await frame.getByPlaceholder(/MM \/ (AA|YY)/).fill("12 / 34");
  await frame.getByPlaceholder("CVC").fill("123");
  const country = frame.locator("select[name=country]");
  if (await country.count()) await country.selectOption("FR");
}

export const env = {
  employeeEmail: process.env.E2E_EMPLOYEE_EMAIL,
  employeePassword: process.env.E2E_EMPLOYEE_PASSWORD,
  adminEmail: process.env.E2E_ADMIN_EMAIL,
  adminPassword: process.env.E2E_ADMIN_PASSWORD,
  adminTotp: process.env.E2E_ADMIN_TOTP_SECRET,
  tableQrUrl: process.env.E2E_TABLE_QR_URL,
  stripeTest: process.env.E2E_STRIPE_TEST === "1",
};
