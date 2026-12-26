import express, { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { pusher, userChannel } from "../../lib/pusher.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";

// pusher-js sends these form-encoded
const authBody = z.object({
  socket_id: z.string().regex(/^\d+\.\d+$/, "Not a socket id"),
  channel_name: z.string().max(164).meta({ example: "private-user-665f1c2e8b3a4d0012345678" }),
});
const authResponse = z.object({ auth: z.string() });

export const realtimeRouter = Router();

realtimeRouter.post(
  "/auth",
  express.urlencoded({ extended: false }),
  requireAuth,
  validate({ body: authBody }),
  (req, res) => {
    const { socket_id, channel_name } = req.body as z.infer<typeof authBody>;
    if (channel_name !== userChannel(req.user!._id)) {
      throw new HttpError(403, "forbidden", "You can only join your own channel");
    }
    if (!pusher) throw new HttpError(503, "realtime_off", "Live updates are not set up");
    const body: z.infer<typeof authResponse> = pusher.authorizeChannel(socket_id, channel_name);
    res.json(body);
  },
);

export const realtimePaths: ZodOpenApiPathsObject = {
  "/api/realtime/auth": {
    post: {
      summary: "Let the signed-in user join their own private Pusher channel",
      description:
        "Called by pusher-js. The only channel allowed is `private-user-<the user's id>`; each new notification arrives on it as a `notification` event, and a `sessions` event whenever one of the user's sign-ins starts or ends.",
      requestBody: {
        content: { "application/x-www-form-urlencoded": { schema: authBody }, ...json(authBody) },
      },
      responses: {
        "200": { description: "The signature pusher-js joins with", content: json(authResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "403": errorResponse("Another user's channel, or a blocked account (forbidden, blocked)"),
        "503": errorResponse("Pusher is not set up (realtime_off)"),
      },
    },
  },
};
