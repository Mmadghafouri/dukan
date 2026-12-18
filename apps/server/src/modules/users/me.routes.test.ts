import request, { type Response } from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { sendMail, type Mail } from "../../lib/mailer.js";
import { useTestDb } from "../../test/db.js";
import { signedTelegram } from "../../test/telegram.js";
import { EmailCode } from "../auth/email-code.model.js";
import { signAccessToken } from "../auth/session.js";
import { User } from "./user.model.js";

vi.mock("../../lib/mailer.js", () => ({ sendMail: vi.fn() }));
const mailed = vi.mocked(sendMail);

useTestDb();
const app = createApp();

beforeEach(async () => {
  mailed.mockClear();
  await EmailCode.deleteMany({});
});

function cookies(res: Response) {
  const set = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (set ?? []).map((c) => c.split(";")[0]).join("; ");
}

const password = "correct horse battery";
let n = 0;
async function signUp() {
  const email = `me${++n}@example.com`;
  const res = await request(app).post("/api/auth/signup").send({ name: "Sara", email, password });
  return { email, cookie: cookies(res) };
}
const signIn = async (email: string) =>
  cookies(await request(app).post("/api/auth/signin").send({ email, password }));
const patch = (cookie: string, body: object) =>
  request(app).patch("/api/me").set("Cookie", cookie).send(body);

describe("GET /api/me", () => {
  it("is 401 without cookies", async () => {
    expect((await request(app).get("/api/me")).status).toBe(401);
  });

  it("returns the user and whether they have a password", async () => {
    const { cookie, email } = await signUp();
    const res = await request(app).get("/api/me").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ user: { email, name: "Sara" }, hasPassword: true });
  });
});

describe("PATCH /api/me", () => {
  it("changes name and locale", async () => {
    const { cookie } = await signUp();
    const res = await patch(cookie, { name: "Sara Karimi", locale: "fa" });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: "Sara Karimi", locale: "fa" });
  });

  it("removes the photo", async () => {
    const { cookie, email } = await signUp();
    await User.updateOne({ email }, { avatarUrl: "https://example.com/a.png" });
    const res = await patch(cookie, { removeAvatar: true });
    expect(res.status).toBe(200);
    expect(res.body.user.avatarUrl).toBeNull();
  });

  it("changes the email only with the current password, and asks to confirm it again", async () => {
    const { cookie, email } = await signUp();
    await User.updateOne({ email }, { emailVerified: true });
    const next = `new${n}@example.com`;

    const without = await patch(cookie, { email: next });
    expect(without.status).toBe(400);
    expect(without.body.error.fields.currentPassword).toBe("The current password is wrong");

    const res = await patch(cookie, { email: next, currentPassword: password });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: next, emailVerified: false });
    expect((mailed.mock.lastCall?.[0] as Mail).to).toBe(next);
  });

  it("refuses an email used by another account", async () => {
    const { email: taken } = await signUp();
    const { cookie } = await signUp();
    const res = await patch(cookie, { email: taken, currentPassword: password });
    expect(res.status).toBe(409);
    expect(res.body.error.fields.email).toMatch(/used by another account/);
  });

  it("adds an email to an account without one (no password needed)", async () => {
    const user = await User.create({ name: "Telegram user", telegramId: `tg${++n}` });
    const cookie = `access_token=${signAccessToken(user.id)}`;
    const me = await request(app).get("/api/me").set("Cookie", cookie);
    expect(me.body).toMatchObject({ user: { email: null }, hasPassword: false });

    const res = await patch(cookie, { email: `tg${n}@example.com` });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: `tg${n}@example.com`, emailVerified: false });
    expect(mailed).toHaveBeenCalledOnce();
  });

  it("changes the password with the current one and signs out every other device", async () => {
    const { cookie, email } = await signUp();
    const other = await signIn(email);

    const wrong = await patch(cookie, { password: "a brand new secret", currentPassword: "nope" });
    expect(wrong.status).toBe(400);

    const res = await patch(cookie, { password: "a brand new secret", currentPassword: password });
    expect(res.status).toBe(200);
    expect((await request(app).get("/api/me").set("Cookie", other)).status).toBe(401);
    const fresh = await request(app).get("/api/me").set("Cookie", cookies(res));
    expect(fresh.status).toBe(200);
    const signin = await request(app)
      .post("/api/auth/signin")
      .send({ email, password: "a brand new secret" });
    expect(signin.status).toBe(200);
  });
});

describe("/api/me/sessions", () => {
  it("lists each signed-in device and marks this one", async () => {
    const { cookie, email } = await signUp();
    await signIn(email);
    const res = await request(app).get("/api/me/sessions").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.sessions).toHaveLength(2);
    expect(res.body.sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
  });

  it("signs one device out, and only the user's own", async () => {
    const { cookie, email } = await signUp();
    const other = await signIn(email);
    const list = await request(app).get("/api/me/sessions").set("Cookie", cookie);
    const target = list.body.sessions.find((s: { current: boolean }) => !s.current).id as string;

    const stranger = (await signUp()).cookie;
    const denied = await request(app).delete(`/api/me/sessions/${target}`).set("Cookie", stranger);
    expect(denied.status).toBe(404);

    const res = await request(app).delete(`/api/me/sessions/${target}`).set("Cookie", cookie);
    expect(res.status).toBe(204);
    // Its refresh token no longer works.
    expect((await request(app).post("/api/auth/refresh").set("Cookie", other)).status).toBe(401);
    const after = await request(app).get("/api/me/sessions").set("Cookie", cookie);
    expect(after.body.sessions).toHaveLength(1);
  });
});

describe("linking and unlinking", () => {
  const telegram = (id: number) =>
    signedTelegram({ id, first_name: "Sara", auth_date: Math.floor(Date.now() / 1000) });

  it("links Telegram and shows it on the profile", async () => {
    const { cookie } = await signUp();
    const res = await request(app)
      .post("/api/me/telegram")
      .set("Cookie", cookie)
      .send(telegram(5000 + ++n));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ google: false, telegram: true });
  });

  it("refuses a Telegram account another user has, and a forged one", async () => {
    const id = 6000 + ++n;
    await User.create({ name: "Owner", telegramId: String(id) });
    const { cookie } = await signUp();
    const taken = await request(app)
      .post("/api/me/telegram")
      .set("Cookie", cookie)
      .send(telegram(id));
    expect(taken.status).toBe(409);
    const forged = { ...telegram(id + 1), id: 1 };
    const res = await request(app).post("/api/me/telegram").set("Cookie", cookie).send(forged);
    expect(res.status).toBe(401);
  });

  it("unlinks a provider while an email remains", async () => {
    const { cookie, email } = await signUp();
    await User.updateOne({ email }, { googleId: `g-me${n}` });
    const res = await request(app).delete("/api/me/google").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.google).toBe(false);
  });

  it("refuses to remove the last way to sign in", async () => {
    const user = await User.create({ name: "Only Telegram", telegramId: `tg-last${++n}` });
    const cookie = `access_token=${signAccessToken(user.id)}`;
    const res = await request(app).delete("/api/me/telegram").set("Cookie", cookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("last_method");

    await User.updateOne({ _id: user._id }, { googleId: `g-last${n}` });
    expect((await request(app).delete("/api/me/telegram").set("Cookie", cookie)).status).toBe(200);
  });
});
