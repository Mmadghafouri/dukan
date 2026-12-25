import { defineConfig, devices } from "@playwright/test";

// E2E_BASE_URL runs the tests against another port, beside a `pnpm dev` on 3000
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL },
  // A dev server compiles a page on its first visit, which can take longer than 5 s (the page after
  // Sign in, say); CI tests the production build
  expect: { timeout: process.env.CI ? 5_000 : 15_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Locally this reuses a running `pnpm dev`; CI builds and serves production
  webServer: {
    command: "pnpm build && pnpm start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
