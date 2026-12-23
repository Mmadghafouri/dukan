import { model, Schema, type Types } from "mongoose";

export const MAX_VISITS = 50;
export const VISIT_DAYS = 30;

/** A signed-in user's latest view of a product page: one per product, gone after 30 days. */
const visitSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  viewedAt: { type: Date, required: true },
});
visitSchema.index({ user: 1, product: 1 }, { unique: true });
visitSchema.index({ user: 1, viewedAt: -1 });
visitSchema.index({ viewedAt: 1 }, { expireAfterSeconds: VISIT_DAYS * 24 * 60 * 60 });

export const Visit = model("Visit", visitSchema);

/** Moves the product to the top of the user's visits and keeps the 50 newest. */
export async function recordVisit(user: Types.ObjectId, product: Types.ObjectId, at = new Date()) {
  await Visit.updateOne({ user, product }, { viewedAt: at }, { upsert: true });
  const older = await Visit.find({ user })
    .sort({ viewedAt: -1, _id: -1 })
    .skip(MAX_VISITS)
    .select({ _id: 1 })
    .lean();
  if (older.length) await Visit.deleteMany({ _id: { $in: older.map((v) => v._id) } });
}
