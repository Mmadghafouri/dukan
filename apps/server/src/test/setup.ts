import { vi } from "vitest";
import { pusher } from "../lib/pusher.js";
import { qstash } from "../lib/qstash.js";

if (!pusher || !qstash) throw new Error("vitest.config.ts sets fake PUSHER_* and QSTASH_* keys");

// No test talks to Pusher or QStash: these are spies that succeed.
vi.spyOn(pusher, "trigger").mockResolvedValue({} as Awaited<ReturnType<typeof pusher.trigger>>);
vi.spyOn(qstash, "publishJSON").mockResolvedValue({
  messageId: "msg_test",
  url: "",
  deduplicated: false,
});
