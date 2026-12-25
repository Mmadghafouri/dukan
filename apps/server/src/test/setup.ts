import mongoose from "mongoose";
import { beforeEach, vi } from "vitest";
import { pusher } from "../lib/pusher.js";
import { qstash } from "../lib/qstash.js";
import { RateHit } from "../middleware/rate-limit.js";

if (!pusher || !qstash) throw new Error("vitest.config.ts sets fake PUSHER_* and QSTASH_* keys");
const services = { pusher, qstash };

// No test talks to Pusher or QStash: these are spies that succeed.
function stub() {
  if (!vi.isMockFunction(services.pusher.trigger)) {
    vi.spyOn(services.pusher, "trigger").mockResolvedValue(
      {} as Awaited<ReturnType<typeof services.pusher.trigger>>,
    );
  }
  if (!vi.isMockFunction(services.qstash.publishJSON)) {
    vi.spyOn(services.qstash, "publishJSON").mockResolvedValue({
      messageId: "msg_test",
      url: "",
      deduplicated: false,
    });
  }
}
stub();
// A test file's vi.restoreAllMocks() also removes these; put them back before every test, or
// later tests call the real services (slow, and a timeout under load).
beforeEach(stub);

// Every test is a fresh visitor: rate-limit counts from earlier tests (one shared test IP) would
// otherwise trip limits like 10 sign-ups an hour. Tests that check a limit count within one test.
beforeEach(async () => {
  if (mongoose.connection.readyState === 1) await RateHit.deleteMany({});
});
