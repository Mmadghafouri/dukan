import { model, Schema } from "mongoose";
import { LOCALES } from "../users/user.model.js";

/** How often something was searched on the site in one language. */
const popularSearchSchema = new Schema({
  locale: { type: String, enum: LOCALES, required: true },
  q: { type: String, required: true },
  count: { type: Number, default: 0 },
});
popularSearchSchema.index({ locale: 1, q: 1 }, { unique: true });
popularSearchSchema.index({ locale: 1, count: -1 });

export const PopularSearch = model("PopularSearch", popularSearchSchema);
