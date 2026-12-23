import type { Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { Package, type RETURN_REASONS } from "./order.model.js";

export const RETURN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ReturnInput = {
  reason: (typeof RETURN_REASONS)[number];
  details?: string;
  photos: string[];
};

/**
 * Opens a return request on the buyer's delivered package, within 7 real days of delivery (also
 * in demo mode). No money moves: the seller's earning stays pending while the request is open.
 * 404 if it is not the buyer's, 409 `not_returnable` if it is not delivered or the window closed.
 */
export async function requestReturn(id: string, user: Types.ObjectId, input: ReturnInput) {
  const now = new Date();
  const returnRequest = { ...input, at: now };
  const pkg = await Package.findOneAndUpdate(
    {
      _id: id,
      user,
      status: "delivered",
      deliveredAt: { $gte: new Date(now.getTime() - RETURN_DAYS * DAY_MS) },
    },
    {
      status: "return_requested",
      returnRequest,
      $push: { history: { status: "return_requested", at: now } },
    },
    { returnDocument: "after" },
  );
  if (!pkg) {
    if (!(await Package.exists({ _id: id, user }))) {
      throw new HttpError(404, "not_found", "No such package");
    }
    throw new HttpError(
      409,
      "not_returnable",
      "Only a package delivered in the last 7 days can be returned",
    );
  }
  return returnRequest;
}
