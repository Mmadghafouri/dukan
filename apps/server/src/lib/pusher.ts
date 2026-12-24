import Pusher from "pusher";
import { env } from "./env.js";
import { countUsage } from "./usage.js";

/** The Pusher client, or null when the PUSHER_* keys are not set. */
export const pusher =
  env.PUSHER_APP_ID && env.PUSHER_KEY && env.PUSHER_SECRET && env.PUSHER_CLUSTER
    ? new Pusher({
        appId: env.PUSHER_APP_ID,
        key: env.PUSHER_KEY,
        secret: env.PUSHER_SECRET,
        cluster: env.PUSHER_CLUSTER,
        useTLS: true,
      })
    : null;

/** Each user's own private channel; only they may join it (POST /api/realtime/auth). */
export const userChannel = (userId: unknown) => `private-user-${String(userId)}`;

/** Sends an event to one user's channel. Never throws: a missed live update is not an error. */
export async function pushTo(userId: unknown, event: string, data: unknown) {
  if (!pusher) return;
  try {
    await pusher.trigger(userChannel(userId), event, data);
    countUsage("pusher");
  } catch (err) {
    console.error(`[pusher] ${event} for ${String(userId)} failed`, err);
  }
}
