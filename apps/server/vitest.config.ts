import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The first run downloads the MongoDB binary for mongodb-memory-server.
    hookTimeout: 120_000,
    setupFiles: ["src/test/setup.ts"],
    globalSetup: ["src/test/global-setup.ts"],
    // Tests connect to mongodb-memory-server themselves; these only satisfy lib/env.ts.
    env: {
      MONGODB_URI: "mongodb://unused",
      AUTH_SECRET: "test-secret-at-least-32-characters-long",
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-secret",
      TELEGRAM_BOT_TOKEN: "123456:test-bot-token",
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test",
      STRIPE_SECRET_KEY: "sk_test_unused",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
      // Fake keys: authorizeChannel signs locally, and src/test/setup.ts stubs trigger.
      PUSHER_APP_ID: "1",
      PUSHER_KEY: "test-key",
      PUSHER_SECRET: "test-secret",
      PUSHER_CLUSTER: "eu",
      // Fake QStash keys: src/test/setup.ts stubs publishJSON; src/test/qstash.ts signs with these.
      QSTASH_TOKEN: "qstash-test-token",
      QSTASH_CURRENT_SIGNING_KEY: "sig_test_current",
      QSTASH_NEXT_SIGNING_KEY: "sig_test_next",
    },
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // schedule.ts is a one-off command, like index.ts.
      exclude: ["src/**/*.test.ts", "src/index.ts", "src/jobs/schedule.ts"],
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
