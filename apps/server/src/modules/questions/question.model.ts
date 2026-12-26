import { model, Schema } from "mongoose";
import { LOCALES } from "../users/user.model.js";

/** Shown beside an answer: by a seller of the product, by Dukan (a Super-admin), or by a buyer. */
export const ANSWER_BADGES = ["seller", "store", "verified_buyer"] as const;

// Buyers write in any language: the page's is kept, and readers' Translate presses are kept per
// language so each text goes to DeepL once
const translatable = {
  lang: { type: String, enum: LOCALES },
  translations: { type: Map, of: String },
};

const votable = {
  likes: { type: Number, min: 0, default: 0 },
  dislikes: { type: Number, min: 0, default: 0 },
  // Set by a Super-admin (moderation); hidden posts leave the lists.
  hidden: { type: Boolean, default: false },
};

/** A signed-in user's question about a product. */
const questionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    ...translatable,
    ...votable,
    // When and why a moderator hid it, for the Recently hidden list.
    hiddenAt: Date,
    hiddenReason: String,
  },
  { timestamps: true },
);
questionSchema.index({ product: 1, hidden: 1, createdAt: -1 });
export const Question = model("Question", questionSchema);

/** An answer to a question, or a reply to an answer (one level deep: `parent` is an answer). */
const answerSchema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: "Question", required: true, index: true },
    parent: { type: Schema.Types.ObjectId, ref: "Answer" },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    // Worked out when the answer is written.
    badge: { type: String, enum: ANSWER_BADGES },
    ...translatable,
    ...votable,
  },
  { timestamps: true },
);
export const Answer = model("Answer", answerSchema);
