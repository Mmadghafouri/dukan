import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { Review } from "../modules/reviews/review.model.js";
import { Store } from "../modules/stores/store.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { ACTIVITY_ORDERS, seedActivity } from "./activity.js";
import { seedCatalog } from "./catalog.js";

useTestDb({ replSet: true });
const app = createApp();

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
}, 180_000);

describe("seedActivity", () => {
  it("fills the marketplace with dated orders, reviews and questions, the same on every run", async () => {
    const first = await seedActivity();
    const counts = async () => ({
      orders: await Order.countDocuments(),
      packages: await Package.countDocuments(),
      reviews: await Review.countDocuments(),
      questions: await Question.countDocuments(),
      answers: await Answer.countDocuments(),
      entries: await LedgerEntry.countDocuments(),
    });
    const once = await counts();
    const second = await seedActivity();
    expect(await counts()).toEqual(once);
    expect(second).toEqual(first);

    expect(once.orders).toBe(ACTIVITY_ORDERS);
    expect(once.reviews).toBeGreaterThan(30);
    expect(once.questions).toBeGreaterThan(20);
    expect(once.answers).toBeGreaterThan(10);

    // Spread over the last 60 days, the last week busiest
    const week = await Order.countDocuments({
      createdAt: { $gte: new Date(Date.now() - 7 * 86_400_000) },
    });
    expect(week).toBeGreaterThan(20);
    expect(
      await Order.countDocuments({ createdAt: { $lt: new Date(Date.now() - 61 * 86_400_000) } }),
    ).toBe(0);

    // Karimi Tech's seller panel keeps its own sales
    const karimi = await Store.findOne({ slug: "karimi-tech" }).orFail();
    expect(await Package.countDocuments({ store: karimi._id })).toBe(0);

    // Every review belongs to a delivered package of its buyer
    for (const review of await Review.find()) {
      const pkg = await Package.findById(review.package).orFail();
      expect(pkg.status).toBe("delivered");
      expect(pkg.user.equals(review.user)).toBe(true);
    }

    // Wallets match their ledger entries
    for (const wallet of await Wallet.find()) {
      const rebuilt = await rebuild(wallet._id);
      expect(wallet.toObject()).toMatchObject(rebuilt);
    }

    const page = await request(app).get("/api/products?sort=best_selling");
    expect(page.status).toBe(200);
    expect(page.body.total).toBeGreaterThan(0);
  }, 180_000);
});
