import { expect, type APIRequestContext, test } from "@playwright/test";

const PASSWORD = "correct horse battery staple";

/** A new visitor account, made outside the browser so the browser stays a guest. Its email is not confirmed. */
async function newAccount(request: APIRequestContext) {
  const email = `checkout-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;
  const res = await request.post("/api/auth/signup", {
    data: { name: "Test Buyer", email, password: PASSWORD },
  });
  expect(res.status(), await res.text()).toBe(201);
  return email;
}

/** As a guest: one item in the browser cart, then the cart page's checkout button. */
async function guestCheckout(page: import("@playwright/test").Page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/p/iphone-16-pro", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await page.goto("/cart", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Continue to address" }).click();
}

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a guest who checks out signs in and comes back to Address with the cart merged", async ({
  page,
  request,
}) => {
  const email = await newAccount(request);
  await guestCheckout(page);
  await expect(page).toHaveURL(/\/signin\?next=%2Fcheckout%2Faddress/);

  await signIn(page, email);
  await expect(page).toHaveURL(/\/checkout\/address$/);
  await expect(page.getByRole("heading", { name: "Delivery address" })).toBeVisible();
  // The guest's item is now in the account cart, so the order summary has it
  await expect(page.getByText("Items (1)").first()).toBeVisible();
});

test("an account without a confirmed email must confirm one before it can continue", async ({
  page,
  request,
}) => {
  const email = await newAccount(request);
  await guestCheckout(page);
  await signIn(page, email);
  await expect(page).toHaveURL(/\/checkout\/address$/);

  await expect(page.getByRole("heading", { name: "Add your email" })).toBeVisible();
  // A 6-digit code is asked for; until it is confirmed, Continue stays off
  await expect(page.getByRole("button", { name: /Send code|Confirm/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to review" })).toBeDisabled();
});
