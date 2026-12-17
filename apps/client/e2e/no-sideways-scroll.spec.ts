import { globSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Every page under app/[locale]. shortcut: routes with a [dynamic] segment are skipped; give them
// sample params here once the first one exists.
const routes = globSync("**/page.tsx", { cwd: "src/app/[locale]" })
  .map((file) => file.replaceAll("\\", "/").replace(/\/?page\.tsx$/, ""))
  .filter((route) => !route.includes("["))
  .map((route) => "/" + route.replace(/\([^/]+\)\/?/g, "")); // route groups are not in the URL

const locales = ["", "/fa"]; // English has no prefix
const widths = [320, 375, 390, 768, 1024, 1280, 1440];

for (const locale of locales) {
  for (const route of routes) {
    const path = (locale + route).replace(/\/$/, "") || "/";

    test(`${path} never scrolls sideways`, async ({ page }) => {
      await page.goto(path);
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
