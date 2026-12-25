import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedKarimiSales } from "../../seed/karimi.js";
import { useTestDb } from "../../test/db.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Product } from "../catalog/product.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Question } from "../questions/question.model.js";
import { Review } from "../reviews/review.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Report } from "../votes/vote.model.js";

useTestDb({ replSet: true });
const app = createApp();

let owner: Types.ObjectId;
let reporters: Types.ObjectId[] = [];
const as = (user: Types.ObjectId) => `${ACCESS_COOKIE}=${signAccessToken(String(user))}`;
const queue = (query = "", user = owner) =>
  request(app).get(`/api/admin/moderation${query}`).set("Cookie", as(user));
const act = (kind: string, id: unknown, action: string) =>
  request(app).post(`/api/admin/moderation/${kind}/${id}/${action}`).set("Cookie", as(owner));

/** Reports the post once by each of the first `reasons.length` reporters. */
async function report(
  kind: "review" | "question",
  target: Types.ObjectId,
  reasons: (string | undefined)[],
) {
  await Report.insertMany(
    reasons.map((reason, i) => ({ user: reporters[i], kind, target, reason })),
  );
}

async function aReview() {
  const review = await Review.findOne({
    hidden: false,
    _id: { $nin: await Report.distinct("target") },
  }).orFail();
  return review;
}

async function aQuestion() {
  const product = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
  const user = (await User.create({ name: "Hamid R.", email: `hamid${Date.now()}@example.com` }))
    ._id;
  return Question.create({
    user,
    product: product._id,
    text: "Is this stolen? The price is too low.",
  });
}

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  await seedKarimiSales();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
  reporters = (
    await User.insertMany(
      [1, 2, 3].map((i) => ({ name: `Reporter ${i}`, email: `r${i}@example.com` })),
    )
  ).map((u) => u._id);
});

describe("GET /api/admin/moderation", () => {
  it("lists reported posts with their reasons, most given first", async () => {
    const review = await aReview();
    await report("review", review._id, [
      "Spam or advertising",
      "Contact details",
      "Spam or advertising",
    ]);
    const question = await aQuestion();
    await report("question", question._id, [undefined]);

    const res = await queue();
    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({ all: 2, review: 1, question: 1 });
    const row = res.body.reports.find((r: { id: string }) => r.id === String(review._id));
    expect(row).toMatchObject({
      kind: "review",
      stars: review.stars,
      title: review.title,
      reports: 3,
      reasons: [
        { reason: "Spam or advertising", n: 2 },
        { reason: "Contact details", n: 1 },
      ],
    });
    expect(row.product.slug).toBeTruthy();
    expect((await queue("?kind=question")).body.reports).toHaveLength(1);
    await Report.deleteMany({});
  });

  it("is for Super-admins only", async () => {
    expect((await queue("", reporters[0]!)).status).toBe(403);
  });
});

describe("moderation actions", () => {
  it("Hide takes a review out of the ratings and lists it as hidden; Restore puts it back", async () => {
    const review = await aReview();
    await report("review", review._id, ["Fake review", "Fake review"]);
    const before = await Product.findById(review.product).orFail();
    const storeBefore = await Store.findById(review.store).orFail();

    expect((await act("review", review._id, "hide")).status).toBe(204);
    const hidden = await Review.findById(review._id).orFail();
    expect(hidden).toMatchObject({ hidden: true, hiddenReason: "Fake review" });
    expect(hidden.hiddenAt).toBeInstanceOf(Date);
    expect((await Product.findById(review.product).orFail()).ratingCount).toBe(
      before.ratingCount - 1,
    );
    expect((await Store.findById(review.store).orFail()).ratingCount).toBe(
      storeBefore.ratingCount - 1,
    );
    expect(await Report.countDocuments({ target: review._id })).toBe(0);
    const { body } = await queue();
    expect(body.reports).toHaveLength(0);
    expect(body.hidden[0]).toMatchObject({
      kind: "review",
      id: String(review._id),
      reason: "Fake review",
    });
    expect((await act("review", review._id, "hide")).status).toBe(409);

    expect((await act("review", review._id, "restore")).status).toBe(204);
    expect((await Review.findById(review._id).orFail()).hidden).toBe(false);
    expect((await Product.findById(review.product).orFail()).ratingCount).toBe(before.ratingCount);
    expect((await act("review", review._id, "restore")).status).toBe(409);
  });

  it("Hide and warn hides a question and tells its author", async () => {
    const question = await aQuestion();
    await report("question", question._id, ["Accuses a seller without proof"]);
    expect((await act("question", question._id, "hide_warn")).status).toBe(204);
    expect((await Question.findById(question._id).orFail()).hidden).toBe(true);
    const [notice] = await Notification.find({ user: question.user, kind: "post_warned" }).lean();
    expect(notice?.data).toMatchObject({ post: "question", product: "iphone-16-pro" });
    expect(notice?.link).toBe("/account/questions");
  });

  it("Keep dismisses the reports and leaves the post up", async () => {
    const review = await aReview();
    await report("review", review._id, ["Rude"]);
    expect((await act("review", review._id, "keep")).status).toBe(204);
    expect((await Review.findById(review._id).orFail()).hidden).toBe(false);
    expect(await Report.countDocuments({ target: review._id })).toBe(0);
    expect((await queue()).body.reports).toHaveLength(0);
  });

  it("answers 404 for an unknown post and 400 for an unknown action", async () => {
    expect((await act("review", "0123456789abcdef01234567", "hide")).status).toBe(404);
    const review = await aReview();
    expect((await act("review", review._id, "delete")).status).toBe(400);
  });
});
