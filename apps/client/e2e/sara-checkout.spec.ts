import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

// Needs the API with its Stripe keys and Stripe's webhook forwarded to it (`stripe listen`),
// since the card part places the order through the webhook.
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
  await page.getByRole("button", { name: /Pay \$846\.99 by card/ }).waitFor();

  const card = page.frameLocator('iframe[title*="Secure payment input frame"]').first();
  await card.getByLabel("Card number").fill("4242 4242 4242 4242");
  await card.getByLabel(/Expiration/).fill("12 / 34");
  await card.getByLabel("Security code").fill("123");
  const zip = card.getByLabel(/ZIP|Postal/);
  if (await zip.isVisible()) await zip.fill("10001");
  await page.getByRole("button", { name: /Pay \$846\.99 by card/ }).click();

  // The webhook places the order a moment after Stripe accepts the card
  await expect(page).toHaveURL(/\/checkout\/result/, { timeout: 30_000 });
  await expect(page.getByText("SA-10482").first()).toBeVisible({ timeout: 30_000 });

  await page.goto("/account/wallet", { waitUntil: "networkidle" });
  await expect(page.getByText("$248.50").first()).toBeVisible();
});
