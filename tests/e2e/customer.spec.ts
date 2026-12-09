import { expect, test } from "@playwright/test";
import { env, fillStripeCard } from "./helpers";

/**
 * Customer journeys. Prerequisites on the target environment (preview/staging):
 *  - at least one PUBLISHED product in a PUBLISHED category ("latte" used below),
 *  - NETWORK_AUTH_PROVIDER=development (non-production only) or a real router adapter,
 *  - Stripe TEST keys and webhooks delivered to /api/payments/webhook (Stripe CLI or Dashboard endpoint),
 *  - E2E_STRIPE_TEST=1 to run the payment scenarios.
 */

test.describe("menu and cart", () => {
  test("browse, customise, see supplement prices, and keep the cart after a refresh", async ({ page }) => {
    await page.goto("/menu");
    await expect(page.getByRole("heading", { name: /carte|menu/i }).or(page.locator("h2").first())).toBeVisible();
    await page.getByPlaceholder(/Rechercher|Search/).fill("latte");
    await page.getByRole("button", { name: /^Latte/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("+0,50 €").first()).toBeVisible(); // supplements priced before adding
    await dialog.getByRole("button", { name: /Ajouter|Add/ }).click();
    await expect(page.getByRole("link", { name: /Panier|Cart/ })).toContainText("1");
    await page.reload();
    await expect(page.getByRole("link", { name: /Panier|Cart/ })).toContainText("1");
    await page.goto("/cart");
    await page.getByRole("button", { name: "+" }).first().click();
    await expect(page.getByText("2", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: /Retirer|Remove/ }).first().click();
    await expect(page.getByText(/panier est vide|cart is empty/i)).toBeVisible();
  });

  test("switches between French and English", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Langue|Language/ }).click();
    await expect(page.getByText(/Order from your table/)).toBeVisible();
    await page.getByRole("button", { name: /Langue|Language/ }).click();
    await expect(page.getByText(/Commandez à table/)).toBeVisible();
  });
});

test.describe("takeaway checkout (Stripe test mode)", () => {
  test.skip(!env.stripeTest, "Set E2E_STRIPE_TEST=1 against an environment with Stripe test keys and webhooks");

  async function addLatteAndCheckout(page: import("@playwright/test").Page) {
    await page.goto("/menu");
    await page.getByRole("button", { name: /^Latte/ }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: /Ajouter|Add/ }).click();
    await page.goto("/cart");
    await page.getByRole("radio", { name: /À emporter|Takeaway/ }).click();
    await page.getByRole("button", { name: /Commander|Checkout/ }).click();
    await expect(page).toHaveURL(/\/checkout/);
  }

  test("successful card payment → confirmed by webhook → collection number", async ({ page }) => {
    await addLatteAndCheckout(page);
    await fillStripeCard(page, "4242 4242 4242 4242");
    await page.getByRole("button", { name: /Payer|Pay/ }).click();
    await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}/, { timeout: 30_000 });
    // The page shows "waiting" until the signed webhook marks the order paid.
    await expect(page.getByText(/Paiement confirmé|Payment confirmed/)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/numéro de retrait|collection number/i)).toBeVisible();
    await expect(page.getByText(/^A\d{3}$/)).toBeVisible();
  });

  test("declined card shows an error and leaves the order payable", async ({ page }) => {
    await addLatteAndCheckout(page);
    await fillStripeCard(page, "4000 0000 0000 0002");
    await page.getByRole("button", { name: /Payer|Pay/ }).click();
    await expect(page.getByRole("alert")).toContainText(/refus|declined/i, { timeout: 30_000 });
    await expect(page).toHaveURL(/\/checkout/);
  });
});

test.describe("dine-in", () => {
  test.skip(!env.tableQrUrl, "Set E2E_TABLE_QR_URL to a test table's QR URL (/t/<token>)");

  test("scanning a table QR opens a verified table session", async ({ page }) => {
    await page.goto(env.tableQrUrl!);
    await expect(page).toHaveURL(/\/menu\?table=\d+/);
    await expect(page.getByText(/Table \d+/).first()).toBeVisible();
    await page.goto("/cart");
  });
});
