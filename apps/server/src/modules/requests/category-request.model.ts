import { model, Schema } from "mongoose";
import { LOCALES } from "../users/user.model.js";

export const CATEGORY_REQUEST_STATUSES = ["pending", "added", "rejected"] as const;

/**
 * A seller's ask for a category none fits. Never approved automatically: an admin adds it with
 * names in all four languages (PRD, Requests and auto-processing).
 */
const categoryRequestSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    store: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    status: { type: String, enum: CATEGORY_REQUEST_STATUSES, default: "pending" },
    rejectReason: String,
    // The language the name and the note were written in.
    locale: { type: String, enum: LOCALES, default: "en" },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    // Where it goes; none for a new top-level category.
    parent: { type: Schema.Types.ObjectId, ref: "Category" },
    // What the seller will list there.
    note: { type: String, required: true, trim: true, maxlength: 300 },
    // The category the admin made for it.
    category: { type: Schema.Types.ObjectId, ref: "Category" },
  },
  { timestamps: true },
);
categoryRequestSchema.index({ user: 1, createdAt: -1 });

export const CategoryRequest = model("CategoryRequest", categoryRequestSchema);
