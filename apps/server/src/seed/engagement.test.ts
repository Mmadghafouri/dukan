import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Product } from "../modules/catalog/product.model.js";
import { Order } from "../modules/orders/order.model.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { Review } from "../modules/reviews/review.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";
import { seedEngagement } from "./engagement.js";

useTestDb();
const app = createApp();

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
}, 180_000);

describe("seedEngagement", () => {
  it("gives the iPhone 16 Pro the frames' reviews and questions, once, without new totals", async () => {
    const before = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
    await seedEngagement();
    await seedEngagement();

    expect(await Review.countDocuments()).toBe(2);
    expect(await Question.countDocuments()).toBe(2);
    expect(await Answer.countDocuments()).toBe(2);
    expect(await Order.countDocuments({ number: { $in: ["SA-10301", "SA-10302"] } })).toBe(2);
    const after = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
    expect(after.ratingCount).toBe(before.ratingCount);

    const reviews = await request(app).get("/api/reviews?product=iphone-16-pro&sort=helpful");
    expect(reviews.body.reviews).toMatchObject([
      { author: "Daniel P.", stars: 5, likes: 128, condition: "new", store: { name: "TechHaus" } },
      { author: "Omar R.", stars: 4, likes: 64, condition: "used", grade: "like_new" },
    ]);
    expect(reviews.body.summary.count).toBe(2148);

    const questions = await request(app).get("/api/questions?product=iphone-16-pro");
    expect(questions.body.questions).toMatchObject([
      { author: "Ali H.", answers: [{ author: "Daniel P.", badge: "verified_buyer" }] },
      { author: "Lena M.", answers: [{ author: "Lana A.", badge: "seller" }] },
    ]);
  });
});
