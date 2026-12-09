import { expect, test } from "@playwright/test";
import { env, staffLogin } from "./helpers";

test.describe("kitchen dashboard", () => {
  test.skip(!env.employeeEmail || !env.employeePassword, "Set E2E_EMPLOYEE_EMAIL / E2E_EMPLOYEE_PASSWORD (test employee account)");

  test("employee signs in and sees the five workflow columns", async ({ page }) => {
    await staffLogin(page, env.employeeEmail!, env.employeePassword!);
    await expect(page).toHaveURL(/\/kitchen\/orders/);
    for (const col of ["Nouvelles", "Acceptées", "En préparation", "Prêtes", "Terminées"]) {
      await expect(page.getByRole("region", { name: col })).toBeVisible();
    }
    await expect(page.getByText(/Temps réel|Actualisation auto/)).toBeVisible();
  });

  test("employee advances the oldest new order (if any) through the workflow", async ({ page }) => {
    await staffLogin(page, env.employeeEmail!, env.employeePassword!);
    const column = page.getByRole("region", { name: "Nouvelles" });
    const card = column.locator("article").first();
    test.skip((await card.count()) === 0, "No paid order waiting — run the takeaway checkout test first");
    const number = (await card.locator("p.display").first().textContent())?.trim();
    await card.getByRole("button", { name: "Accepter" }).click();
    const accepted = page.getByRole("region", { name: "Acceptées" }).locator("article", { hasText: number! });
    await accepted.getByRole("button", { name: "Préparer" }).click();
    const preparing = page.getByRole("region", { name: "En préparation" }).locator("article", { hasText: number! });
    await preparing.getByRole("button", { name: "Prête" }).click();
    const ready = page.getByRole("region", { name: "Prêtes" }).locator("article", { hasText: number! });
    await ready.getByRole("button", { name: /Retirée|Servie à table/ }).click();
    await expect(page.getByRole("region", { name: "Terminées" }).locator("article", { hasText: number! })).toBeVisible();
  });

  test("employee cannot open the admin", async ({ page }) => {
    await staffLogin(page, env.employeeEmail!, env.employeePassword!);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/staff\/forbidden/);
  });
});

test.describe("admin", () => {
  test.skip(!env.adminEmail || !env.adminPassword || !env.adminTotp, "Set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD / E2E_ADMIN_TOTP_SECRET");

  test("admin passes MFA and manages a product price and availability", async ({ page }) => {
    await staffLogin(page, env.adminEmail!, env.adminPassword!, env.adminTotp!);
    await expect(page).toHaveURL(/\/admin/);
    await page.goto("/admin/products");
    const row = page.getByRole("row").filter({ hasText: "Latte" }).first();
    await row.getByRole("button", { name: /Rendre (in)?disponible/ }).click();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await row.getByRole("button", { name: /Rendre (in)?disponible/ }).click();
    await page.goto("/admin/audit-logs?action=product");
    await expect(page.getByText("product.availability").first()).toBeVisible();
  });

  test("admin creates a table and generates its QR code", async ({ page }) => {
    await staffLogin(page, env.adminEmail!, env.adminPassword!, env.adminTotp!);
    await page.goto("/admin/tables");
    await page.getByRole("button", { name: "Nouvelle table" }).click();
    const n = String(900 + Math.floor(Math.random() * 90));
    await page.getByLabel("Numéro").fill(n);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.goto("/admin/qr-codes");
    page.once("dialog", (d) => void d.accept());
    await page.locator("article, div").filter({ hasText: `Table ${n}` }).getByRole("button", { name: /Générer|Régénérer/ }).first().click();
    await expect(page.locator("svg").first()).toBeVisible();
  });
});
