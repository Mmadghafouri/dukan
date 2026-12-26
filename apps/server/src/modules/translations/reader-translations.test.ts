import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { makePackage, offersOf, signUp } from "../../test/engagement.js";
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

// DeepL stand-in: "Hi" to FA comes back as "[FA] Hi"; it finds Persian in Persian letters
const deepl = vi.fn(async (_url: string, init: RequestInit) => {
  const { text, target_lang } = JSON.parse(init.body as string);
  return Response.json({
    translations: text.map((t: string) => ({
      text: `[${target_lang}] ${t}`,
      detected_source_language: /\p{Script=Arabic}/u.test(t) ? "FA" : "EN",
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

const questions = async (locale: string) =>
  (await request(app).get(`/api/questions?product=${NOVA}`).set("Accept-Language", locale)).body
    .questions as { id: string; text: string; translated?: object }[];
const reviews = async (locale: string) =>
  (await request(app).get(`/api/reviews?product=${NOVA}`).set("Accept-Language", locale)).body
    .reviews as { id: string; translated?: object }[];

describe("lists translate what buyers wrote into the reader's language", () => {
  it("sends a question in another language with its translation, and saves it", async () => {
    const q = (await questions("en")).find((x) => x.id === question)!;
    expect(q.text).toBe("آیا شارژر دارد؟");
    expect(q.translated).toEqual({ text: "[EN-US] آیا شارژر دارد؟", from: "fa" });
    expect(deepl).toHaveBeenCalledTimes(1);
    // Read again, by anyone: the saved copy, without asking DeepL
    deepl.mockClear();
    expect((await questions("en")).find((x) => x.id === question)!.translated).toEqual(
      q.translated,
    );
    expect(deepl).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ body: expect.stringContaining("شارژر") }),
    );
  });

  it("sends a post in the page's language as it is", async () => {
    const q = (await questions("fa")).find((x) => x.id === question)!;
    expect(q.translated).toBeUndefined();
  });

  it("translates a review's title, text, pros and cons, keeping each in its place", async () => {
    const r = (await reviews("fa")).find((x) => x.id === review)!;
    expect(r.translated).toEqual({
      title: "[FA] Great camera",
      text: "[FA] Sharp photos at night.",
      pros: ["[FA] Camera", "[FA] Battery"],
      cons: ["[FA] No charger"],
      from: "en",
    });
  });

  it("drops a review's translations when it is edited", async () => {
    await request(app)
      .put(`/api/reviews/${review}`)
      .set("Cookie", sara.cookie)
      .send({ stars: 4, title: "Good camera", text: "Sharp photos.", pros: [], cons: [] });
    expect((await Review.findById(review).lean())?.translations).toBeUndefined();
    const r = (await reviews("fa")).find((x) => x.id === review)! as {
      translated: { title: string };
    };
    expect(r.translated.title).toBe("[FA] Good camera");
  });

  it("shows the originals without a DeepL key, or when DeepL fails", async () => {
    await Question.updateOne({ _id: question }, { $unset: { translations: 1 } });
    env.DEEPL_API_KEY = undefined;
    expect((await questions("ar")).find((x) => x.id === question)!.translated).toBeUndefined();
    env.DEEPL_API_KEY = "test-key:fx";
    deepl.mockResolvedValue(new Response("", { status: 456 }));
    const res = await request(app)
      .get(`/api/questions?product=${NOVA}`)
      .set("Accept-Language", "ar");
    expect(res.status).toBe(200);
    expect(
      res.body.questions.find((x: { id: string }) => x.id === question).translated,
    ).toBeUndefined();
  });
});
