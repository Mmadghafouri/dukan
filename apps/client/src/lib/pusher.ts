import Pusher from "pusher-js";
import { fetchWithRefresh } from "./api";

let client: Pusher | null | undefined;

/**
 * The browser's one Pusher connection, or null when NEXT_PUBLIC_PUSHER_KEY is not set (the site
 * then works without live updates). Private channels are signed by POST /api/realtime/auth.
 */
export function getPusher() {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  if (client !== undefined) return client;
  client = key
    ? new Pusher(key, {
        cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER ?? "eu",
        channelAuthorization: {
          // Through fetchWithRefresh, so an expired 15-minute access cookie is refreshed first
          customHandler: ({ socketId, channelName }, callback) => {
            fetchWithRefresh(
              new Request("/api/realtime/auth", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ socket_id: socketId, channel_name: channelName }),
              }),
            )
              .then(async (res) => {
                if (!res.ok) throw new Error(`Realtime auth answered ${res.status}`);
                callback(null, await res.json());
              })
              .catch((err: Error) => callback(err, null));
          },
          // Unused with a custom handler, but the type asks for them
          endpoint: "/api/realtime/auth",
          transport: "ajax",
        },
      })
    : null;
  return client;
}

/** Each user's own private channel, as the server names it. */
export const userChannel = (userId: string) => `private-user-${userId}`;
