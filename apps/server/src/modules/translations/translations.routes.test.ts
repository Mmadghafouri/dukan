import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { makePackage, objectId, offersOf, signUp } from "../../test/engagement.js";
import { Question } from "../questions/question.model.js";
import { Review } from "../reviews/review.model.js";

useTestDb();
const app = createApp();
const NOVA = "iphone-16-pro";

let sara: Awaited<ReturnType<typeof signUp>>;
let question = "";
let review = "";
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  sara = await signUp(app, "sara@example.com", "Sara Karimi");
  // Asked on the Persian page
  const asked = await request(app)
    .post("/api/questions")
    .set("Cookie", sara.cookie)
    .set("Accept-Language", "fa")
    .send({ product: NOVA, text: "آیا شارژر دارد؟" });
  question = asked.body.id;
  const offers = await offersOf(NOVA, "techhaus");
  const pkg = await makePackage(sara.id, NOVA, offers.slice(0, 1));
  const written = await request(app)
    .post("/api/reviews")
    .set("Cookie", sara.cookie)
    .send({
      package: String(pkg._id),
      offer: String(offers[0]!._id),
      stars: 5,
      title: "Great camera",
      text: "Sharp photos at night.",
      pros: ["Camera", "Battery"],
      cons: ["No charger"],
    });
  review = written.body.id;
}, 180_000);

// DeepL stand-in: "Hi" to FA comes back as "[FA] Hi", and it always finds Persian
const deepl = vi.fn(async (_url: string, init: RequestInit) => {
  const { text, target_lang } = JSON.parse(init.body as string);
  return Response.json({
    translations: text.map((t: string) => ({
      text: `[${target_lang}] ${t}`,
      detected_source_language: "FA",
    })),
  });
});
beforeEach(() => {
  env.DEEPL_API_KEY = "test-key:fx";
  deepl.mockClear();
  vi.stubGlobal("fetch", deepl);
});
afterEach(() => {
  env.DEEPL_API_KEY = undefined;
  vi.unstubAllGlobals();
});

const translate = (body: object, locale = "en") =>
  request(app).post("/api/translations").set("Accept-Language", locale).send(body);

describe("POST /api/translations", () => {
  it("lists say which language each post is in", async () => {
    const list = await request(app).get(`/api/questions?product=${NOVA}`);
    expect(list.body.questions.find((q: { id: string }) => q.id === question).lang).toBe("fa");
  });

  it("translates a question once, then serves the saved copy", async () => {
    const first = await translate({ kind: "question", id: question });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ text: "[EN-US] آیا شارژر دارد؟", from: "fa" });
    const again = await translate({ kind: "question", id: question });
    expect(again.body).toEqual(first.body);
    expect(deepl).toHaveBeenCalledTimes(1);
  });

  it("sends back a text already in the page's language without asking DeepL", async () => {
    const res = await translate({ kind: "question", id: question }, "fa");
    expect(res.body).toEqual({ text: "آیا شارژر دارد؟", from: "fa" });
    expect(deepl).not.toHaveBeenCalled();
  });

  it("translates a review's title, text, pros and cons, keeping each in its place", async () => {
    const res = await translate({ kind: "review", id: review }, "fa");
    expect(res.body).toEqual({
      title: "[FA] Great camera",
      text: "[FA] Sharp photos at night.",
      pros: ["[FA] Camera", "[FA] Battery"],
      cons: ["[FA] No charger"],
      from: "fa",
    });
  });

  it("drops a review's translations when it is edited", async () => {
    await request(app)
      .put(`/api/reviews/${review}`)
      .set("Cookie", sara.cookie)
      .send({ stars: 4, title: "Good camera", text: "Sharp photos.", pros: [], cons: [] });
    const saved = await Review.findById(review).lean();
    expect(saved?.translations).toBeUndefined();
    const res = await translate({ kind: "review", id: review }, "fa");
    expect(res.body.title).toBe("[FA] Good camera");
  });

  it("is 404 for a hidden or unknown post, 400 for a bad kind", async () => {
    await Question.updateOne({ _id: question }, { hidden: true });
    expect((await translate({ kind: "question", id: question })).status).toBe(404);
    await Question.updateOne({ _id: question }, { hidden: false });
    expect((await translate({ kind: "answer", id: objectId() })).status).toBe(404);
    expect((await translate({ kind: "store", id: question })).status).toBe(400);
  });

  it("is 503 without a DeepL key, and 502 when DeepL fails", async () => {
    await Question.updateOne({ _id: question }, { $unset: { translations: 1 } });
    env.DEEPL_API_KEY = undefined;
    const off = await translate({ kind: "question", id: question });
    expect(off.status).toBe(503);
    expect(off.body.error.code).toBe("translate_off");
    env.DEEPL_API_KEY = "test-key:fx";
    deepl.mockResolvedValueOnce(new Response("", { status: 456 }));
    const failed = await translate({ kind: "question", id: question });
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe("translate_failed");
  });
});
