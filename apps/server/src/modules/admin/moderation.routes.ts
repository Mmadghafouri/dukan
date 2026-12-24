import { Router } from "express";
import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Product } from "../catalog/product.model.js";
import { notify } from "../notifications/notify.js";
import { Question } from "../questions/question.model.js";
import { tally } from "../reviews/ratings.js";
import { Review } from "../reviews/review.model.js";
import { User } from "../users/user.model.js";
import { Report, REPORT_TARGETS, type ReportTarget } from "../votes/vote.model.js";
import { adminErrors, requireAdmin } from "./admin.js";

const HIDDEN_SHOWN = 20;
const ACTIONS = ["hide_warn", "hide", "keep", "restore"] as const;

const listQuery = z.object({ kind: z.enum(["all", ...REPORT_TARGETS]).default("all") });
const actionParams = z.object({
  kind: z.enum(REPORT_TARGETS),
  id: z.string().regex(/^[0-9a-f]{24}$/, "Not an id"),
  action: z.enum(ACTIONS),
});

const post = {
  kind: z.enum(REPORT_TARGETS),
  id: z.string(),
  product: z.object({ title: z.string(), slug: z.string() }),
  author: z.string(),
};
const moderationResponse = z.object({
  counts: z.record(z.enum(["all", ...REPORT_TARGETS]), z.int()),
  reports: z
    .array(
      z.object({
        ...post,
        store: z.string().optional().meta({ description: "A review's seller" }),
        stars: z.int().optional(),
        title: z.string().optional(),
        text: z.string(),
        postedAt: z.iso.datetime(),
        reports: z.int(),
        reasons: z
          .array(z.object({ reason: z.string(), n: z.int() }))
          .meta({ description: "Most given first; an empty reason is a report without one" }),
        lastReportedAt: z.iso.datetime(),
      }),
    )
    .meta({ description: "Reported posts that are still up, most recently reported first" }),
  hidden: z
    .array(
      z.object({ ...post, reason: z.string().optional(), hiddenAt: z.iso.datetime().optional() }),
    )
    .meta({ description: `The last ${HIDDEN_SHOWN} hidden posts, newest first` }),
});

type Grouped = {
  _id: Types.ObjectId;
  kind: ReportTarget;
  n: number;
  last: Date;
  reasons: (string | null)[];
};

const MODELS = { review: Review, question: Question } as const;

/** The most given reasons first, as { reason, n }. */
function countReasons(reasons: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const r of reasons) counts.set(r ?? "", (counts.get(r ?? "") ?? 0) + 1);
  return [...counts].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n);
}

/** Names the posts' products and authors. */
async function namer(posts: { product: Types.ObjectId; user: Types.ObjectId }[]) {
  const [products, users] = await Promise.all([
    Product.find({ _id: { $in: posts.map((p) => p.product) } }, { title: 1, slug: 1 }).lean(),
    User.find({ _id: { $in: posts.map((p) => p.user) } }, { name: 1 }).lean(),
  ]);
  return (
    p: { product: Types.ObjectId; user: Types.ObjectId },
    locale: Parameters<typeof inLocale>[1],
  ) => {
    const product = products.find((x) => x._id.equals(p.product));
    return {
      product: { title: product ? inLocale(product.title, locale) : "", slug: product?.slug ?? "" },
      author: users.find((u) => u._id.equals(p.user))?.name ?? "",
    };
  };
}

export const adminModerationRouter = Router();
adminModerationRouter.use(...requireAdmin);

adminModerationRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { kind } = req.query as unknown as z.infer<typeof listQuery>;
  const groups = await Report.aggregate<Grouped>([
    {
      $group: {
        _id: "$target",
        kind: { $first: "$kind" },
        n: { $sum: 1 },
        last: { $max: "$createdAt" },
        reasons: { $push: "$reason" },
      },
    },
    { $sort: { last: -1 } },
  ]);
  const ids = (k: ReportTarget) => groups.filter((g) => g.kind === k).map((g) => g._id);
  const [reviews, questions, hiddenReviews, hiddenQuestions] = await Promise.all([
    Review.find({ _id: { $in: ids("review") }, hidden: false }).lean(),
    Question.find({ _id: { $in: ids("question") }, hidden: false }).lean(),
    Review.find({ hidden: true }).sort({ hiddenAt: -1, updatedAt: -1 }).limit(HIDDEN_SHOWN).lean(),
    Question.find({ hidden: true })
      .sort({ hiddenAt: -1, updatedAt: -1 })
      .limit(HIDDEN_SHOWN)
      .lean(),
  ]);
  const name = await namer([...reviews, ...questions, ...hiddenReviews, ...hiddenQuestions]);
  const reports = groups.flatMap((g) => {
    const review = g.kind === "review" ? reviews.find((r) => r._id.equals(g._id)) : undefined;
    const question = g.kind === "question" ? questions.find((q) => q._id.equals(g._id)) : undefined;
    const target = review ?? question;
    if (!target) return [];
    return [
      {
        kind: g.kind,
        id: String(g._id),
        ...name(target, req.locale),
        store: review?.storeSnapshot?.name ?? undefined,
        stars: review?.stars,
        title: review?.title,
        text: target.text,
        postedAt: target.createdAt.toISOString(),
        reports: g.n,
        reasons: countReasons(g.reasons),
        lastReportedAt: g.last.toISOString(),
      },
    ];
  });
  const hidden = [
    ...hiddenReviews.map((r) => ({ kind: "review" as const, doc: r })),
    ...hiddenQuestions.map((q) => ({ kind: "question" as const, doc: q })),
  ]
    .sort((a, b) => (b.doc.hiddenAt?.getTime() ?? 0) - (a.doc.hiddenAt?.getTime() ?? 0))
    .slice(0, HIDDEN_SHOWN)
    .map(({ kind, doc }) => ({
      kind,
      id: String(doc._id),
      ...name(doc, req.locale),
      reason: doc.hiddenReason ?? undefined,
      hiddenAt: doc.hiddenAt?.toISOString(),
    }));
  const body: z.infer<typeof moderationResponse> = {
    counts: {
      all: reports.length,
      review: reports.filter((r) => r.kind === "review").length,
      question: reports.filter((r) => r.kind === "question").length,
    },
    reports: kind === "all" ? reports : reports.filter((r) => r.kind === kind),
    hidden,
  };
  res.json(body);
});

const notAllowed = (message: string) => new HttpError(409, "not_allowed", message);

/**
 * Hides or shows a post, in one transaction with its product's and store's rating totals for a
 * review. Returns the post, or null if it was already in that state.
 */
function setHidden(kind: ReportTarget, id: string, hidden: boolean, reason?: string) {
  return mongoose.connection.transaction(async (session) => {
    const change = hidden
      ? { hidden, hiddenAt: new Date(), ...(reason && { hiddenReason: reason }) }
      : { hidden, $unset: { hiddenAt: 1, hiddenReason: 1 } };
    const model = MODELS[kind] as typeof Review;
    const doc = await model.findOneAndUpdate({ _id: id, hidden: !hidden }, change, {
      session,
      timestamps: false,
    });
    if (doc && kind === "review") await tally(doc, hidden ? -1 : 1, session);
    return doc;
  });
}

adminModerationRouter.post(
  "/:kind/:id/:action",
  validate({ params: actionParams }),
  async (req, res) => {
    const { kind, id, action } = req.params as z.infer<typeof actionParams>;
    const model = MODELS[kind] as typeof Review;
    if (!(await model.exists({ _id: id })))
      throw new HttpError(404, "not_found", `No such ${kind}`);
    if (action === "hide" || action === "hide_warn") {
      const reports = await Report.find({ target: id }, { reason: 1 }).lean();
      const reason = countReasons(reports.map((r) => r.reason ?? null)).find(
        (r) => r.reason,
      )?.reason;
      const doc = await setHidden(kind, id, true, reason);
      if (!doc) throw notAllowed(`This ${kind} is hidden already`);
      if (action === "hide_warn") {
        const [author, product] = await Promise.all([
          User.findById(doc.user, { locale: 1 }).lean(),
          Product.findById(doc.product, { title: 1, slug: 1 }).lean(),
        ]);
        await notify(doc.user, "post_warned", {
          post: kind,
          item: product ? inLocale(product.title, author?.locale ?? "en") : "",
          product: product?.slug ?? "",
        });
      }
    } else if (action === "restore") {
      if (!(await setHidden(kind, id, false))) throw notAllowed(`This ${kind} is not hidden`);
    }
    // Every action closes the reports: kept or restored posts leave the queue until reported again.
    await Report.deleteMany({ target: id });
    res.status(204).end();
  },
);

export const adminModerationPaths: ZodOpenApiPathsObject = {
  "/api/admin/moderation": {
    get: {
      summary: "Reported reviews and questions, and the recently hidden ones",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "The queue", content: json(moderationResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/moderation/{kind}/{id}/{action}": {
    post: {
      summary: "Hide and warn, Hide, Keep, or Restore a review or question",
      description:
        "Hide and warn also tells the author, in the app and by email. Hiding a review takes it out of its product's and store's ratings; restoring puts it back. Every action dismisses the post's reports.",
      requestParams: { path: actionParams },
      responses: {
        "204": { description: "Done" },
        "400": errorResponse("Invalid input"),
        ...adminErrors,
        "404": errorResponse("No such review or question"),
        "409": errorResponse("Hidden already, or not hidden (not_allowed)"),
      },
    },
  },
};
