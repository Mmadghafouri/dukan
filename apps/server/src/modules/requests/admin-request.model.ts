import mongoose, { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { User } from "../users/user.model.js";
import { SELLER_REQUEST_STATUSES } from "./seller-request.model.js";

/** A Become an admin request: a reason, approved like a seller request. */
const adminRequestSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: SELLER_REQUEST_STATUSES, default: "pending" },
    rejectReason: String,
    history: [
      new Schema(
        { status: { type: String, enum: SELLER_REQUEST_STATUSES }, at: Date },
        { _id: false },
      ),
    ],
    reason: { type: String, required: true, trim: true, minlength: 20, maxlength: 300 },
  },
  { timestamps: true },
);
// One open request per account.
adminRequestSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "one_open_request" },
);
adminRequestSchema.index({ user: 1, createdAt: -1 });

export const AdminRequest = model("AdminRequest", adminRequestSchema);
export type AdminRequestDoc = HydratedDocument<InferSchemaType<typeof adminRequestSchema>>;

/**
 * Pending → Approved and the Super-admin role, in one transaction. Returns the request, or null
 * if it was no longer pending.
 */
export function approveAdminRequest(id: string) {
  return mongoose.connection.transaction(async (session) => {
    const request = await AdminRequest.findOneAndUpdate(
      { _id: id, status: "pending" },
      { status: "approved", $push: { history: { status: "approved", at: new Date() } } },
      { session, returnDocument: "after" },
    );
    if (!request) return null;
    await User.updateOne(
      { _id: request.user },
      { $addToSet: { roles: "superadmin" } },
      { session },
    );
    return request;
  });
}
