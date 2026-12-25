import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { makePackage, objectId, offersOf, signUp } from "../../test/engagement.js";
import { Notification } from "../notifications/notification.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Answer, Question } from "./question.model.js";

useTestDb();
const app = createApp();
const NOVA = "iphone-16-pro";

type Account = Awaited<ReturnType<typeof signUp>>;
let sara: Account, buyer: Account, seller: Account, admin: Account;
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  sara = await signUp(app, "sara@example.com", "Sara Karimi");
  buyer = await signUp(app, "daniel@example.com", "Daniel Park");
  seller = await signUp(app, "seller@example.com", "Tara Haus");
  admin = await signUp(app, "admin@example.com", "Ada Admin");
  // The seller runs TechHaus, which sells the Nova; the buyer received one; Ada is a Super-admin.
  await Store.updateOne({ slug: "techhaus" }, { owner: seller.id });
  await makePackage(buyer.id, NOVA, (await offersOf(NOVA, "techhaus")).slice(0, 1));
  await User.updateOne({ _id: admin.id }, { $push: { roles: "superadmin" } });
}, 180_000);

const ask = (text: string, cookie = sara.cookie) =>
  request(app).post("/api/questions").set("Cookie", cookie).send({ product: NOVA, text });
const answer = (id: string, body: object, cookie: string) =>
  request(app).post(`/api/questions/${id}/answers`).set("Cookie", cookie).send(body);
const notices = (user: string, kind: string) => Notification.countDocuments({ user, kind });

describe("questions and answers", () => {
  let question = "";

  it("asks a question and tells the product's sellers, not the asker", async () => {
    expect((await request(app).post("/api/questions").send({})).status).toBe(401);
    const res = await ask("Does it record 4K video?");
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ author: "Sara K.", answerCount: 0, answers: [] });
    question = res.body.id;
    expect(await notices(seller.id, "question_asked")).toBe(1);
    const notice = await Notification.findOne({ user: seller.id, kind: "question_asked" });
    expect(notice?.link).toBe(`/p/${NOVA}#questions`);
    expect(await notices(sara.id, "question_asked")).toBe(0);
  });

  it("badges answers by who wrote them and tells the asker of each", async () => {
    const res = await answer(question, { text: "Yes, at 30 fps." }, seller.cookie);
    expect(res.status).toBe(201);
    await answer(question, { text: "Up to 4K, and it is stable." }, buyer.cookie);
    await answer(question, { text: "Yes, 4K at 30 fps." }, admin.cookie);
    const own = await answer(question, { text: "Thanks!" }, sara.cookie);
    const badges = own.body.answers.map((a: { author: string; badge?: string }) => [
      a.author,
      a.badge,
    ]);
    expect(badges).toEqual([
      ["Tara H.", "seller"],
      ["Daniel P.", "verified_buyer"],
      ["Ada A.", "store"],
      ["Sara K.", undefined],
    ]);
    // Three answers by others; her own does not notify her.
    expect(await notices(sara.id, "question_answered")).toBe(3);
  });

  it("allows replies one level deep only", async () => {
    const first = String((await Answer.findOne({ text: "Yes, at 30 fps." }).orFail())._id);
    const reply = await answer(question, { text: "Even at night?", parent: first }, sara.cookie);
    expect(reply.status).toBe(201);
    const thread = reply.body.answers.find((a: { id: string }) => a.id === first);
    expect(thread.replies.map((r: { text: string }) => r.text)).toEqual(["Even at night?"]);
    expect(reply.body.answerCount).toBe(5);

    const replyId = thread.replies[0].id;
    const deep = await answer(question, { text: "Yes.", parent: replyId }, seller.cookie);
    expect(deep.status).toBe(409);
    expect(deep.body.error.code).toBe("too_deep");
    const other = (await ask("Is there a charger in the box?")).body.id;
    expect((await answer(other, { text: "No.", parent: first }, seller.cookie)).status).toBe(404);
    expect((await answer(objectId(), { text: "No." }, seller.cookie)).status).toBe(404);
  });

  it("sorts answers by most helpful, with votes that can change", async () => {
    const admins = String((await Answer.findOne({ text: "Yes, 4K at 30 fps." }).orFail())._id);
    const vote = (value: string, cookie: string) =>
      request(app)
        .put(`/api/questions/answers/${admins}/vote`)
        .set("Cookie", cookie)
        .send({ value });
    expect((await vote("like", buyer.cookie)).body).toEqual({
      likes: 1,
      dislikes: 0,
      myVote: "like",
    });
    await vote("like", seller.cookie);
    await vote("dislike", seller.cookie);
    const list = await request(app)
      .get(`/api/questions?product=${NOVA}`)
      .set("Cookie", buyer.cookie);
    const thread = list.body.questions.find((q: { id: string }) => q.id === question);
    expect(thread.answers[0]).toMatchObject({ id: admins, likes: 1, dislikes: 1, myVote: "like" });

    const liked = await request(app)
      .put(`/api/questions/${question}/vote`)
      .set("Cookie", buyer.cookie)
      .send({ value: "like" });
    expect(liked.body.likes).toBe(1);
  });

  it("leaves hidden questions and answers, and the replies under them, out", async () => {
    const first = await Answer.findOneAndUpdate({ text: "Yes, at 30 fps." }, { hidden: true });
    const list = await request(app).get(`/api/questions?product=${NOVA}`);
    const thread = list.body.questions.find((q: { id: string }) => q.id === question);
    expect(thread.answers.map((a: { id: string }) => a.id)).not.toContain(String(first!._id));
    // The other three answers; the reply went with its answer.
    expect(thread.answerCount).toBe(3);
    const voted = await request(app)
      .put(`/api/questions/answers/${first!._id}/vote`)
      .set("Cookie", buyer.cookie)
      .send({ value: "like" });
    expect(voted.status).toBe(404);

    const reported = await request(app)
      .post(`/api/questions/${question}/report`)
      .set("Cookie", buyer.cookie)
      .send({ reason: "Spam" });
    expect(reported.status).toBe(204);
    await Question.updateOne({ _id: question }, { hidden: true });
    const after = await request(app).get(`/api/questions?product=${NOVA}`);
    expect(after.body.questions.map((q: { id: string }) => q.id)).not.toContain(question);
    expect((await answer(question, { text: "Hello" }, buyer.cookie)).status).toBe(404);
  });

  it("is 404 for a product that is not live", async () => {
    expect((await request(app).get("/api/questions?product=nope")).status).toBe(404);
    expect((await ask("Anyone know?", sara.cookie).send({ product: "nope" })).status).toBe(404);
  });
});

describe("GET /api/questions/mine", () => {
  it("lists asked questions with their top answer, and answered ones with your answer", async () => {
    expect((await request(app).get("/api/questions/mine")).status).toBe(401);
    const asked = (await ask("Is there a charger in the box?")).body.id as string;
    await answer(asked, { text: "No, only a USB-C cable." }, seller.cookie);

    const mine = await request(app).get("/api/questions/mine").set("Cookie", sara.cookie);
    expect(mine.status).toBe(200);
    expect(mine.body.questions[0]).toMatchObject({
      id: asked,
      product: { slug: NOVA, title: "iPhone 16 Pro" },
      featured: { text: "No, only a USB-C cable.", badge: "seller" },
    });
    expect(mine.body.askedCount).toBe(mine.body.questions.length);

    const theirs = await request(app)
      .get("/api/questions/mine?tab=answered")
      .set("Cookie", seller.cookie);
    expect(theirs.body.questions.map((q: { id: string }) => q.id)).toContain(asked);
    const row = theirs.body.questions.find((q: { id: string }) => q.id === asked);
    expect(row.featured).toMatchObject({ author: "Tara H.", text: "No, only a USB-C cable." });
    expect(theirs.body.answeredCount).toBe(theirs.body.questions.length);
    expect(theirs.body.askedCount).toBe(0);
  });
});
