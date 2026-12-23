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
  await keepNewest(user);
}

/** Adds visits made before sign-in; a product keeps its latest view. */
export async function mergeVisits(
  user: Types.ObjectId,
  seen: { product: Types.ObjectId; at: Date }[],
) {
  const oldest = Date.now() - VISIT_DAYS * 24 * 60 * 60 * 1000;
  const fresh = seen.filter(({ at }) => at.getTime() > oldest && at.getTime() <= Date.now());
  if (!fresh.length) return;
  await Visit.bulkWrite(
    fresh.map(({ product, at }) => ({
      updateOne: { filter: { user, product }, update: { $max: { viewedAt: at } }, upsert: true },
    })),
  );
  await keepNewest(user);
}

async function keepNewest(user: Types.ObjectId) {
  const older = await Visit.find({ user })
    .sort({ viewedAt: -1, _id: -1 })
    .skip(MAX_VISITS)
    .select({ _id: 1 })
    .lean();
  if (older.length) await Visit.deleteMany({ _id: { $in: older.map((v) => v._id) } });
}
