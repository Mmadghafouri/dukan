import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { cancelPackage } from "./cancel.js";

const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not a package id") });
const cancelResponse = z.object({
  refundCents: z
    .int()
    .meta({ description: "Put in the buyer's wallet: items + shipping − its discount share" }),
});

export const packagesRouter = Router();
packagesRouter.use(requireAuth);

packagesRouter.post("/:id/cancel", validate({ params: idParams }), async (req, res) => {
  const body: z.infer<typeof cancelResponse> = await cancelPackage(
    (req.params as z.infer<typeof idParams>).id,
    req.user!._id,
  );
  res.json(body);
});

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
};
