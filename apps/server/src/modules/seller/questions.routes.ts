import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { inLocale } from "../../lib/translated.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Answer, Question } from "../questions/question.model.js";
import { shortName } from "../reviews/ratings.js";
import { Offer } from "../stores/offer.model.js";
import type { StoreDoc } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { requireStore, storeErrors, storeOf } from "./seller.js";

// shortcut: the newest 50 per tab and no pages; add paging if a store gets more waiting questions.
const LIMIT = 50;

const listQuery = z.object({ tab: z.enum(["waiting", "answered"]).default("waiting") });

const sellerQuestion = z
  .object({
    id: z.string().meta({ description: "Answer it with POST /api/questions/{id}/answers" }),
    text: z.string(),
    author: z.string().meta({ description: "First name and last initial, such as Lena M." }),
    createdAt: z.iso.datetime(),
    product: z.object({ slug: z.string(), title: z.string(), image: z.string().optional() }),
    answer: z
      .object({ id: z.string(), text: z.string(), likes: z.int(), createdAt: z.iso.datetime() })
      .optional()
      .meta({ description: "The store's first answer, in the Answered tab" }),
  })
  .meta({ id: "SellerQuestion" });

const listResponse = z.object({
  counts: z.object({ waiting: z.int(), answered: z.int() }),
  questions: z.array(sellerQuestion).meta({ description: "Newest first" }),
});

/**
 * The store's questions: those about products it has an offer of, that the store's owner has not
 * answered (waiting), and those the owner answered. Replies do not count as answers.
 */
async function storeQuestions(store: StoreDoc) {
  const variants = await Offer.find({ store: store._id }).distinct("variant");
  const products = await Variant.find({ _id: { $in: variants } }).distinct("product");
  const answers = await Answer.find(
    { user: store.owner, parent: { $exists: false }, hidden: false },
    { question: 1, text: 1, likes: 1, createdAt: 1 },
  )
    .sort({ createdAt: 1 })
    .lean();
  const answered = [...new Set(answers.map((a) => String(a.question)))];
  return {
    answers,
    waiting: {
      product: { $in: products },
      _id: { $nin: answered },
      user: { $ne: store.owner },
      hidden: false,
    },
    answered: { _id: { $in: answered }, hidden: false },
  };
}

/** How many questions wait for the store's answer, for the side menu. */
export async function countWaiting(store: StoreDoc) {
  return Question.countDocuments((await storeQuestions(store)).waiting);
}

export const sellerQuestionsRouter = Router();

sellerQuestionsRouter.get(
  "/",
  ...requireStore,
  validate({ query: listQuery }),
  async (req, res) => {
    const { tab } = req.query as z.infer<typeof listQuery>;
    const { answers, ...filters } = await storeQuestions(storeOf(res));
    const [docs, waiting, answered] = await Promise.all([
      Question.find(filters[tab]).sort({ createdAt: -1 }).limit(LIMIT).lean(),
      Question.countDocuments(filters.waiting),
      Question.countDocuments(filters.answered),
    ]);
    const [users, products] = await Promise.all([
      User.find({ _id: { $in: docs.map((q) => q.user) } }, { name: 1 }).lean(),
      Product.find(
        { _id: { $in: docs.map((q) => q.product) } },
        { slug: 1, title: 1, images: { $slice: 1 } },
      ).lean(),
    ]);
    const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
    const productOf = new Map(products.map((p) => [String(p._id), p]));
    const body: z.infer<typeof listResponse> = {
      counts: { waiting, answered },
      questions: docs.map((q) => {
        const product = productOf.get(String(q.product));
        const answer = answers.find((a) => a.question.equals(q._id));
        return {
          id: String(q._id),
          text: q.text,
          author: shortName(nameOf.get(String(q.user)) ?? ""),
          createdAt: q.createdAt.toISOString(),
          product: {
            slug: product?.slug ?? "",
            title: product ? inLocale(product.title, req.locale) : "",
            image: product?.images[0],
          },
          answer: answer && {
            id: String(answer._id),
            text: answer.text,
            likes: answer.likes,
            createdAt: answer.createdAt.toISOString(),
          },
        };
      }),
    };
    res.json(body);
  },
);

export const sellerQuestionsPaths: ZodOpenApiPathsObject = {
  "/api/seller/questions": {
    get: {
      summary:
        "Questions about the store's products: waiting for its answer, or answered by it, with each tab's count",
      description:
        "The store answers with POST /api/questions/{id}/answers, which gives the answer the Seller badge and tells the asker.",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One tab of questions", content: json(listResponse) },
        ...storeErrors,
      },
    },
  },
};
