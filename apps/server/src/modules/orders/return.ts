import mongoose, { type Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { reverseMoney } from "./cancel.js";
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
      // One request per package: a rejected one is final.
      returnRequest: { $exists: false },
    },
    {
      status: "return_requested",
      returnRequest: {
        ...returnRequest,
        status: "pending",
        history: [{ status: "pending", at: now }],
      },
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
      "Only a package delivered in the last 7 days, and not returned before, can be returned",
    );
  }
  return returnRequest;
}

const stepped = (status: string, at = new Date()) => ({
  "returnRequest.status": status,
  $push: { "returnRequest.history": { status, at } },
});

/** Pending → Approved, if the request is still pending. No money moves yet. */
export async function approveReturn(id: string) {
  const { modifiedCount } = await Package.updateOne(
    { _id: id, status: "return_requested", "returnRequest.status": "pending" },
    stepped("approved"),
  );
  return modifiedCount === 1;
}

/**
 * Approved → Refunded, in one transaction: the package becomes Returned, what the buyer paid for
 * it goes to their wallet, and the seller's pending earning, the commission and the platform's
 * discount cost are reversed. The items are not restocked (decided by the owner, 23 Dec 2026).
 * Returns the refund, or null if the request was not approved.
 */
export function refundReturn(id: string) {
  return mongoose.connection.transaction(async (session) => {
    const at = new Date();
    const pkg = await Package.findOneAndUpdate(
      { _id: id, status: "return_requested", "returnRequest.status": "approved" },
      {
        status: "returned",
        "returnRequest.status": "refunded",
        $push: {
          history: { status: "returned", at },
          "returnRequest.history": { status: "refunded", at },
        },
      },
      { session, returnDocument: "after" },
    );
    return pkg ? reverseMoney(pkg, session) : null;
  });
}

/**
 * Turns down an open request (an admin's call, phase 9): the package is Delivered again and its
 * seller's pending earning moves on when the return window closes. No money moves.
 */
export async function rejectReturn(id: string, reason: string) {
  const at = new Date();
  const { modifiedCount } = await Package.updateOne(
    {
      _id: id,
      status: "return_requested",
      "returnRequest.status": { $in: ["pending", "approved"] },
    },
    {
      status: "delivered",
      "returnRequest.status": "rejected",
      "returnRequest.rejectReason": reason,
      $push: {
        history: { status: "delivered", at },
        "returnRequest.history": { status: "rejected", at },
      },
    },
  );
  return modifiedCount === 1;
}
