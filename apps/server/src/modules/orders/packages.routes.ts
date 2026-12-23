import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { cancelPackage } from "./cancel.js";
import { RETURN_REASONS } from "./order.model.js";
import { requestReturn } from "./return.js";
import { notify, packageData } from "../notifications/notify.js";
import { startProcessing } from "../../jobs/advance.js";

const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not a package id") });
const cancelResponse = z.object({
  refundCents: z
    .int()
    .meta({ description: "Put in the buyer's wallet: items + shipping − its discount share" }),
});

const blobPhoto = z
  .url({ protocol: /^https$/, hostname: /\.public\.blob\.vercel-storage\.com$/ })
  .meta({ description: "A URL from POST /api/uploads" });
const returnBody = z.object({
  reason: z.enum(RETURN_REASONS),
  details: z.string().trim().max(500).optional(),
  photos: z.array(blobPhoto).max(3).default([]),
});
const returnResponse = z.object({
  reason: z.enum(RETURN_REASONS),
  details: z.string().optional(),
  photos: z.array(z.string()),
  at: z.iso.datetime(),
});

export const packagesRouter = Router();
packagesRouter.use(requireAuth);

packagesRouter.post("/:id/cancel", validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as z.infer<typeof idParams>;
  const body: z.infer<typeof cancelResponse> = await cancelPackage(id, req.user!._id);
  await notify(req.user!._id, "package_cancelled", {
    ...(await packageData(id)),
    refundCents: body.refundCents,
  });
  res.json(body);
});

packagesRouter.post(
  "/:id/return",
  validate({ params: idParams, body: returnBody }),
  async (req, res) => {
    const input = req.body as z.infer<typeof returnBody>;
    // Only the buyer's own uploads, so a request cannot point at someone else's pictures.
    const mine = `/uploads/${req.user!.id}/`;
    if (input.photos.some((url) => !new URL(url).pathname.startsWith(mine))) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", {
        photos: "Upload the photos first",
      });
    }
    const { id } = req.params as z.infer<typeof idParams>;
    const { at, ...rest } = await requestReturn(id, req.user!._id, input);
    await startProcessing("return", id, "pending");
    const body: z.infer<typeof returnResponse> = { ...rest, at: at.toISOString() };
    await notify(req.user!._id, "return_requested", await packageData(id));
    res.json(body);
  },
);

export const packagesPaths: ZodOpenApiPathsObject = {
  "/api/packages/{id}/cancel": {
    post: {
      summary: "Cancel a package while it is Paid or Checking",
      description:
        "Refunds what was paid for the package to the wallet at once (its discount share is not refunded), takes back the seller's pending earning, the commission and the discount cost, and restores the stock.",
      requestParams: { path: idParams },
      responses: {
        "200": { description: "Cancelled", content: json(cancelResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not the buyer's package (not_found)"),
        "409": errorResponse("Already sending, delivered or cancelled (not_cancellable)"),
      },
    },
  },
  "/api/packages/{id}/return": {
    post: {
      summary: "Ask for a return within 7 days of delivery",
      description:
        "Opens a return request with a reason, optional details and up to 3 photos uploaded first. The package shows Return requested and its seller earning stays pending while the request is open.",
      requestParams: { path: idParams },
      requestBody: { content: json(returnBody) },
      responses: {
        "200": { description: "Return requested", content: json(returnResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not the buyer's package (not_found)"),
        "409": errorResponse(
          "Not delivered, delivered over 7 days ago, or already returned once (not_returnable)",
        ),
      },
    },
  },
};
