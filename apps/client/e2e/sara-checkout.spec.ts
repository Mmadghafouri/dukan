import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

// Needs the API with its MockGateway keys (MOCKGATEWAY_SLUG, MOCKGATEWAY_API_KEY): the card part
// is paid on MockGateway's page, which sends the browser back to the result page.
const password = process.env.E2E_SARA_PASSWORD || `e2e-${randomBytes(9).toString("hex")}`;

test.beforeAll(() => {
  // Sara back to the checkout seed: $498.50, an empty cart, next order SA-10482, this password
  execSync("pnpm --filter server e2e:reset", {
    cwd: "..",
    env: { ...process.env, E2E_SARA_PASSWORD: password },
    stdio: "inherit",
  });
});

async function addToCart(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  const add = page.getByRole("button", { name: "Add to cart", exact: true }).first();
  await add.click();
  // The button shows a check while the badge pops: the line is in the browser cart
  await expect(add).not.toBeVisible();
}

test("a guest adds three items, signs in as Sara, pays $250 from the wallet and the rest by card", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await addToCart(page, "/p/iphone-16-pro");
  await addToCart(page, "/p/marshall-monitor-iii-a-n-c?condition=used");
  await addToCart(page, "/p/xiaomi-smart-led-bulb-2-pack");

  await page.goto("/cart", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Continue to address" }).click();
  await page.getByLabel("Email").fill("sara.karimi@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page).toHaveURL(/\/checkout\/address$/);
  await page.getByRole("link", { name: "Continue to review" }).first().click();
  await expect(page).toHaveURL(/\/checkout\/review$/);
  await page.getByRole("link", { name: "Continue to payment" }).first().click();
  await expect(page).toHaveURL(/\/checkout\/payment$/);
  await expect(page.getByText("$1,096.99").first()).toBeVisible();

  await page.getByRole("radio", { name: /Wallet and card/ }).click();
  await page.getByLabel("From your wallet ($)").fill("250");
  await page.getByRole("button", { name: /Pay \$846\.99 by card/ }).click();

  await expect(page).toHaveURL(/mockgateway\.com\/pg\/pay\//, { timeout: 30_000 });
  // The radio itself is hidden under MockGateway's styled label: click the label's text
  await page.getByText("Payment Succeeded", { exact: true }).click();
  await page.getByRole("button", { name: "Pay $846.99" }).click();

  // Back on the result page, which confirms the payment and so places the order
  await expect(page).toHaveURL(/\/checkout\/result\?payment_intent=/, { timeout: 30_000 });
  await expect(page.getByText("SA-10482").first()).toBeVisible({ timeout: 30_000 });

  await page.goto("/account/wallet", { waitUntil: "networkidle" });
  await expect(page.getByText("$248.50").first()).toBeVisible();
});
