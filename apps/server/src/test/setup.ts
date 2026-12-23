import { vi } from "vitest";
import { pusher } from "../lib/pusher.js";

if (!pusher) throw new Error("vitest.config.ts sets fake PUSHER_* keys");

// No test talks to Pusher: trigger is a spy that succeeds.
vi.spyOn(pusher, "trigger").mockResolvedValue({} as Awaited<ReturnType<typeof pusher.trigger>>);
