import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/index.ts"],
      thresholds: {
        lines: 60,
        // Money, ledger, orders and jobs code must stay at 90% (PRD, CI and quality).
        "src/modules/wallets/**": { lines: 90 },
        "src/modules/orders/**": { lines: 90 },
        "src/jobs/**": { lines: 90 },
      },
    },
  },
});
