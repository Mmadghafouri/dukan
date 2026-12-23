import { model, Schema } from "mongoose";

/** What can be liked, disliked or reported (reports: reviews and questions only). */
export const VOTE_TARGETS = ["review", "question", "answer"] as const;
export type VoteTarget = (typeof VOTE_TARGETS)[number];
export const REPORT_TARGETS = ["review", "question"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

/** One like (1) or dislike (-1) per user and target; the target keeps the counts. */
const voteSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: VOTE_TARGETS, required: true },
    target: { type: Schema.Types.ObjectId, required: true, index: true },
    value: { type: Number, enum: [1, -1], required: true },
  },
  { timestamps: true },
);
voteSchema.index({ user: 1, target: 1 }, { unique: true });
export const Vote = model("Vote", voteSchema);

/** A user's report of a review or question, for moderation (admin panel). Once per user. */
const reportSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: REPORT_TARGETS, required: true },
    target: { type: Schema.Types.ObjectId, required: true, index: true },
    reason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true },
);
reportSchema.index({ user: 1, target: 1 }, { unique: true });
export const Report = model("Report", reportSchema);
