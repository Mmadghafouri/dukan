import type { Model, Types } from "mongoose";
import { z } from "zod";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { json } from "../auth/auth.routes.js";
import { Report, Vote, type ReportTarget, type VoteTarget } from "./vote.model.js";

/** What votes need of a review, question or answer. */
type Votable = { likes: number; dislikes: number; hidden: boolean };

export const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not an id") });
export const voteBody = z.object({
  value: z.enum(["like", "dislike", "none"]).meta({ description: "none takes the vote back" }),
});
export const reportBody = z.object({ reason: z.string().trim().max(300).optional() });
export const myVote = z.enum(["like", "dislike"]).optional().meta({
  description: "The signed-in reader's vote; left out when none or signed out",
});
export const votes = z.object({ likes: z.int(), dislikes: z.int(), myVote });

const VALUE = { like: 1, dislike: -1, none: 0 } as const;
const COUNTER = { 1: "likes", [-1]: "dislikes" } as const;

/**
 * Sets the user's vote on a target that is not hidden: like, dislike, or none to take it back.
 * The swap of the vote is atomic, so the counts stay right when the same user taps twice at once.
 */
export async function castVote(
  target: Model<Votable>,
  kind: VoteTarget,
  id: string,
  user: Types.ObjectId,
  value: keyof typeof VALUE,
) {
  if (!(await target.exists({ _id: id, hidden: false }))) {
    throw new HttpError(404, "not_found", `No such ${kind}`);
  }
  const after = VALUE[value];
  const old =
    after === 0
      ? await Vote.findOneAndDelete({ user, target: id })
      : await Vote.findOneAndUpdate(
          { user, target: id },
          { kind, value: after },
          { upsert: true, returnDocument: "before" },
        );
  const before = (old?.value ?? 0) as -1 | 0 | 1;
  const $inc: Record<string, number> = {};
  if (before) $inc[COUNTER[before]] = -1;
  if (after) $inc[COUNTER[after]] = ($inc[COUNTER[after]] ?? 0) + 1;
  const doc = await target
    .findByIdAndUpdate(id, before === after ? {} : { $inc }, {
      returnDocument: "after",
      timestamps: false,
    })
    .orFail();
  return {
    likes: doc.likes,
    dislikes: doc.dislikes,
    myVote: after === 1 ? ("like" as const) : after === -1 ? ("dislike" as const) : undefined,
  };
}

/** The user's votes on these targets, by target id. */
export async function votesOf(user: Types.ObjectId | undefined, ids: Types.ObjectId[]) {
  if (!user || !ids.length) return new Map<string, "like" | "dislike">();
  const found = await Vote.find({ user, target: { $in: ids } }).lean();
  return new Map(found.map((v) => [String(v.target), v.value === 1 ? "like" : "dislike"] as const));
}

/** Files the user's report of a target that is not hidden; reporting again changes nothing. */
export async function report(
  target: Model<Votable>,
  kind: ReportTarget,
  id: string,
  user: Types.ObjectId,
  reason?: string,
) {
  if (!(await target.exists({ _id: id, hidden: false }))) {
    throw new HttpError(404, "not_found", `No such ${kind}`);
  }
  await Report.updateOne(
    { user, target: id },
    { $setOnInsert: { kind, reason } },
    { upsert: true },
  );
}

/** The OpenAPI entries of a vote route and, for reviews and questions, a report route. */
export function votePaths(path: string, kind: VoteTarget) {
  const shared = {
    requestParams: { path: idParams },
    responses: {
      "400": errorResponse("Invalid input"),
      "401": errorResponse("Not signed in"),
      "404": errorResponse(`No such ${kind}, or it is hidden`),
    },
  };
  return {
    [`${path}/vote`]: {
      put: {
        summary: `Like or dislike a ${kind}, or take the vote back; one vote per user`,
        ...shared,
        requestBody: { content: json(voteBody) },
        responses: {
          ...shared.responses,
          "200": { description: "The new counts", content: json(votes) },
        },
      },
    },
  };
}

export function reportPaths(path: string, kind: ReportTarget) {
  return {
    [`${path}/report`]: {
      post: {
        summary: `Report a ${kind} to the moderators; reporting again changes nothing`,
        requestParams: { path: idParams },
        requestBody: { content: json(reportBody) },
        responses: {
          "204": { description: "Reported" },
          "400": errorResponse("Invalid input"),
          "401": errorResponse("Not signed in"),
          "404": errorResponse(`No such ${kind}, or it is hidden`),
        },
      },
    },
  };
}
