import { globSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Sample values for the [dynamic] segments
const params: Record<string, string> = {
  category: "phones",
  brand: "nova",
  seller: "techhaus",
  slug: "iphone-16-pro",
  missing: "no-such-page",
  number: "SA-10482", // an order; the invoice page reads it too
  token: "no-such-list", // no seeded list is shared, so the shared list page shows its not-found state
};

// Every page under app/[locale]
const routes = globSync("**/page.tsx", { cwd: "src/app/[locale]" })
  .map((file) => file.replaceAll("\\", "/").replace(/\/?page\.tsx$/, ""))
  .map((route) => "/" + route.replace(/\([^/]+\)\/?/g, "")) // route groups are not in the URL
  .map((route) =>
    route.replace(/\[(?:\.\.\.)?(\w+)\]/g, (segment, name: string) => {
      if (!params[name]) throw new Error(`No sample value for ${segment} in ${route}`);
      return params[name];
    }),
  );

const locales = ["", "/fa"]; // English has no prefix
const widths = [320, 375, 390, 768, 1024, 1280, 1440];

for (const locale of locales) {
  for (const route of routes) {
    const path = (locale + route).replace(/\/$/, "") || "/";

    test(`${path} never scrolls sideways`, async ({ page }) => {
      // Products and categories arrive after the load event
      await page.goto(path, { waitUntil: "networkidle" });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 844 });
        const { scrollWidth, innerWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect.soft(scrollWidth, `${path} at ${width}px`).toBeLessThanOrEqual(innerWidth);
      }
    });
  }
}
