import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { notify } from "../notifications/notify.js";
import { Package } from "../orders/order.model.js";
import { shortName } from "../reviews/ratings.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { type Locale, User, type UserDoc } from "../users/user.model.js";
import { readerTranslations, translation } from "../translations/reader-translations.js";
import {
  castVote,
  idParams,
  myVote,
  report,
  reportBody,
  reportPaths,
  votePaths,
  voteBody,
  votesOf,
} from "../votes/votes.js";
import { Answer, ANSWER_BADGES, Question } from "./question.model.js";

const PAGE_SIZE = 10;
const objectId = (what: string) => z.string().regex(/^[0-9a-f]{24}$/, `Not ${what}`);

const listQuery = z.object({
  product: z.string().meta({ description: "Its slug" }),
  page: z.coerce.number().int().min(1).default(1),
});
const askBody = z.object({
  product: z.string().meta({ description: "Its slug" }),
  text: z.string().trim().min(5).max(500),
});
const answerBody = z.object({
  text: z.string().trim().min(1).max(1000),
  parent: objectId("an answer id")
    .optional()
    .meta({ description: "Reply to this answer; replies cannot be replied to" }),
});

const post = z.object({
  id: z.string(),
  author: z.string().meta({ description: "First name and last initial, such as Sara K." }),
  text: z.string(),
  translated: translation.optional(),
  likes: z.int(),
  dislikes: z.int(),
  myVote,
  createdAt: z.iso.datetime(),
});
const reply = post.extend({ badge: z.enum(ANSWER_BADGES).optional() }).meta({ id: "Reply" });
const answer = reply
  .extend({ replies: z.array(reply).meta({ description: "Oldest first" }) })
  .meta({ id: "Answer" });
const question = post
  .extend({
    answerCount: z.int().meta({ description: "Answers and replies" }),
    answers: z.array(answer).meta({ description: "Most helpful first" }),
  })
  .meta({ id: "Question" });
const questionPage = z.object({
  questions: z.array(question).meta({ description: "Newest first" }),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const mineQuery = z.object({
  tab: z.enum(["asked", "answered"]).default("asked"),
});
const myQuestion = question
  .extend({
    product: z.object({ slug: z.string(), title: z.string(), image: z.string().optional() }),
    featured: answer.optional().meta({
      description: "Asked: the most helpful answer. Answered: the user's own answer",
    }),
  })
  .meta({ id: "MyQuestion" });
const mineResponse = z.object({
  questions: z.array(myQuestion).meta({ description: "Newest first" }),
  askedCount: z.int(),
  answeredCount: z.int(),
});

type QuestionDoc = InstanceType<typeof Question>;

/**
 * Questions with their answers and replies that are not hidden, as the API sends them. With a
 * locale, each post not written in it also comes translated (the product page's list).
 */
async function questionViews(questions: QuestionDoc[], viewer?: Types.ObjectId, locale?: Locale) {
  const answers = await Answer.find({
    question: { $in: questions.map((q) => q._id) },
    hidden: false,
  })
    .sort({ likes: -1, createdAt: 1 })
    .lean();
  const posts = [...questions, ...answers];
  const none = new Map<string, z.infer<typeof translation>>();
  const [users, mine, asked, answered] = await Promise.all([
    User.find({ _id: { $in: posts.map((p) => p.user) } }, { name: 1 }).lean(),
    votesOf(
      viewer,
      posts.map((p) => p._id),
    ),
    locale ? readerTranslations(Question as never, questions, locale) : none,
    locale ? readerTranslations(Answer as never, answers, locale) : none,
  ]);
  const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
  const view = (p: (typeof posts)[number]) => ({
    id: String(p._id),
    author: shortName(nameOf.get(String(p.user)) ?? ""),
    text: p.text,
    translated: asked.get(String(p._id)) ?? answered.get(String(p._id)),
    likes: p.likes,
    dislikes: p.dislikes,
    myVote: mine.get(String(p._id)),
    createdAt: p.createdAt.toISOString(),
  });
  const replyView = (a: (typeof answers)[number]) => ({
    ...view(a),
    badge: a.badge ?? undefined,
  });
  return questions.map((q): z.infer<typeof question> => {
    const own = answers.filter((a) => a.question.equals(q._id));
    // A reply whose answer is hidden is hidden with it.
    const top = own.filter((a) => !a.parent);
    return {
      ...view(q),
      answerCount: own.filter((a) => !a.parent || top.some((t) => t._id.equals(a.parent!))).length,
      answers: top.map((a) => ({
        ...replyView(a),
        replies: own
          .filter((r) => r.parent?.equals(a._id))
          .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime())
          .map(replyView),
      })),
    };
  });
}

async function liveProduct(slug: string) {
  const product = await Product.findOne({ slug, status: "live" }, { slug: 1, title: 1 }).lean();
  if (!product) throw new HttpError(404, "not_found", "No such product");
  return product;
}

/** The accounts that own a store with an offer of the product. */
async function sellersOf(product: Types.ObjectId) {
  const variants = await Variant.find({ product }).distinct("_id");
  const stores = await Offer.find({ variant: { $in: variants } }).distinct("store");
  return Store.find({ _id: { $in: stores }, owner: { $exists: true } }).distinct("owner");
}

/** Seller if the user sells the product, Store for a Super-admin, else a buyer who received it. */
async function badgeOf(user: UserDoc, product: { _id: Types.ObjectId; slug: string }) {
  if ((await sellersOf(product._id)).some((id) => id.equals(user._id))) return "seller";
  if (user.roles.includes("superadmin")) return "store";
  const bought = await Package.exists({
    user: user._id,
    deliveredAt: { $exists: true },
    "items.productSlug": product.slug,
  });
  return bought ? "verified_buyer" : undefined;
}

export const questionsRouter = Router();

questionsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const query = req.query as unknown as z.infer<typeof listQuery>;
  const product = await liveProduct(query.product);
  const filter = { product: product._id, hidden: false };
  const [docs, total] = await Promise.all([
    Question.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE),
    Question.countDocuments(filter),
  ]);
  const viewer = (await currentUser(req))?.user._id;
  const body: z.infer<typeof questionPage> = {
    questions: await questionViews(docs, viewer, req.locale),
    total,
    page: query.page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

questionsRouter.get("/mine", requireAuth, validate({ query: mineQuery }), async (req, res) => {
  const { tab } = req.query as z.infer<typeof mineQuery>;
  const user = req.user!._id;
  // Answers and replies the user wrote; a question counts once
  const mineAnswers = await Answer.find({ user, hidden: false }, { question: 1 }).lean();
  const answeredIds = [...new Set(mineAnswers.map((a) => String(a.question)))];
  const answeredFilter = { _id: { $in: answeredIds }, user: { $ne: user }, hidden: false };
  const askedFilter = { user, hidden: false };
  const [docs, askedCount, answeredCount] = await Promise.all([
    Question.find(tab === "asked" ? askedFilter : answeredFilter).sort({ createdAt: -1 }),
    Question.countDocuments(askedFilter),
    Question.countDocuments(answeredFilter),
  ]);
  const [views, products, own] = await Promise.all([
    questionViews(docs, user),
    Product.find(
      { _id: { $in: docs.map((q) => q.product) } },
      { slug: 1, title: 1, images: { $slice: 1 } },
    ).lean(),
    Answer.find({ user, question: { $in: docs.map((q) => q._id) }, hidden: false }, { _id: 1 })
      .sort({ createdAt: 1 })
      .lean(),
  ]);
  const productOf = new Map(products.map((p) => [String(p._id), p]));
  const ownIds = new Set(own.map((a) => String(a._id)));
  const body: z.infer<typeof mineResponse> = {
    askedCount,
    answeredCount,
    questions: views.map((view, i) => {
      const product = productOf.get(String(docs[i]!.product));
      const all = view.answers.flatMap((a) => [
        a,
        ...a.replies.map((r) => ({ ...r, replies: [] })),
      ]);
      return {
        ...view,
        product: {
          slug: product?.slug ?? "",
          title: product ? inLocale(product.title, req.locale) : "",
          image: product?.images[0],
        },
        featured: tab === "asked" ? view.answers[0] : all.find((a) => ownIds.has(a.id)),
      };
    }),
  };
  res.json(body);
});

questionsRouter.post("/", requireAuth, validate({ body: askBody }), async (req, res) => {
  const { product: slug, text } = req.body as z.infer<typeof askBody>;
  const product = await liveProduct(slug);
  const asked = await Question.create({
    user: req.user!._id,
    product: product._id,
    text,
    lang: req.locale,
  });
  const item = inLocale(product.title, req.locale);
  for (const seller of await sellersOf(product._id)) {
    if (seller.equals(req.user!._id)) continue;
    await notify(seller, "question_asked", { product: slug, item, question: String(asked._id) });
  }
  const [body] = await questionViews([asked], req.user!._id);
  res.status(201).json(body);
});

questionsRouter.post(
  "/:id/answers",
  requireAuth,
  validate({ params: idParams, body: answerBody }),
  async (req, res) => {
    const { text, parent } = req.body as z.infer<typeof answerBody>;
    const asked = await Question.findOne({ _id: req.params.id, hidden: false });
    if (!asked) throw new HttpError(404, "not_found", "No such question");
    if (parent) {
      const to = await Answer.findOne({ _id: parent, question: asked._id, hidden: false }).lean();
      if (!to) throw new HttpError(404, "not_found", "No such answer to this question");
      if (to.parent) {
        throw new HttpError(409, "too_deep", "Reply to the answer, not to a reply");
      }
    }
    const product = await Product.findById(asked.product, { slug: 1, title: 1 }).orFail().lean();
    await Answer.create({
      question: asked._id,
      parent,
      user: req.user!._id,
      text,
      lang: req.locale,
      badge: await badgeOf(req.user!, product),
    });
    if (!asked.user.equals(req.user!._id)) {
      await notify(asked.user, "question_answered", {
        product: product.slug,
        item: inLocale(product.title, req.locale),
        question: String(asked._id),
      });
    }
    const [body] = await questionViews([asked], req.user!._id);
    res.status(201).json(body);
  },
);

questionsRouter.put(
  "/:id/vote",
  requireAuth,
  validate({ params: idParams, body: voteBody }),
  async (req, res) => {
    const { value } = req.body as z.infer<typeof voteBody>;
    res.json(await castVote(Question, "question", req.params.id as string, req.user!._id, value));
  },
);

questionsRouter.put(
  "/answers/:id/vote",
  requireAuth,
  validate({ params: idParams, body: voteBody }),
  async (req, res) => {
    const { value } = req.body as z.infer<typeof voteBody>;
    res.json(await castVote(Answer, "answer", req.params.id as string, req.user!._id, value));
  },
);

questionsRouter.post(
  "/:id/report",
  requireAuth,
  validate({ params: idParams, body: reportBody }),
  async (req, res) => {
    const { reason } = req.body as z.infer<typeof reportBody>;
    await report(Question, "question", req.params.id as string, req.user!._id, reason);
    res.status(204).end();
  },
);

const questionOk = { description: "The question with all its answers", content: json(question) };

export const questionsPaths: ZodOpenApiPathsObject = {
  "/api/questions": {
    get: {
      summary: "One page of a product's questions, each with its answers and replies",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "The questions", content: json(questionPage) },
        "400": errorResponse("Invalid input"),
        "404": errorResponse("No live product has this slug"),
      },
    },
    post: {
      summary: "Ask a question about a product; its sellers are notified",
      requestBody: { content: json(askBody) },
      responses: {
        "201": questionOk,
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("No live product has this slug"),
      },
    },
  },
  "/api/questions/mine": {
    get: {
      summary: "Questions the signed-in user asked, or answered, with one answer to show",
      requestParams: { query: mineQuery },
      responses: {
        "200": { description: "The questions", content: json(mineResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
      },
    },
  },
  "/api/questions/{id}/answers": {
    post: {
      summary: "Answer a question, or reply to an answer; the asker is notified",
      description:
        "The answer gets a Seller badge from a seller of the product, a Store badge from a Super-admin and a Verified buyer badge from someone who received it.",
      requestParams: { path: idParams },
      requestBody: { content: json(answerBody) },
      responses: {
        "201": questionOk,
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("No such question, or no such answer to it"),
        "409": errorResponse("The parent is a reply: replies go one level deep"),
      },
    },
  },
  ...votePaths("/api/questions/{id}", "question"),
  ...votePaths("/api/questions/answers/{id}", "answer"),
  ...reportPaths("/api/questions/{id}", "question"),
};
