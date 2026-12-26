import request, { type Response } from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { sendMail, type Mail } from "../../lib/mailer.js";
import { RateHit } from "../../middleware/rate-limit.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";
import { codeEmail } from "./code-email.js";
import { EmailCode } from "./email-code.model.js";

vi.mock("../../lib/mailer.js", () => ({ sendMail: vi.fn() }));
const mailed = vi.mocked(sendMail);

useTestDb();
const app = createApp();

beforeEach(async () => {
  mailed.mockClear();
  await RateHit.deleteMany({});
  await EmailCode.deleteMany({});
});

function cookies(res: Response) {
  const set = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (set ?? []).map((c) => c.split(";")[0]).join("; ");
}

/** The 6-digit code in the last email sent. */
function lastCode() {
  const mail = mailed.mock.lastCall?.[0] as Mail;
  return mail.text
    .match(/(\d{3}) (\d{3})/)!
    .slice(1)
    .join("");
}

let n = 0;
async function signUp(password = "correct horse battery") {
  const email = `code${++n}@example.com`;
  const res = await request(app).post("/api/auth/signup").send({ name: "Sara", email, password });
  return { email, password, cookie: cookies(res) };
}

describe("rate limits", () => {
  it("answers 429 in the error shape after 10 sign-ins for one email", async () => {
    const { email } = await signUp();
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post("/api/auth/signin")
        .send({ email, password: "wrong one" });
      expect(res.status).toBe(401);
    }
    const res = await request(app).post("/api/auth/signin").send({ email, password: "wrong one" });
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: { code: "rate_limited", message: "Too many tries. Wait a few minutes and try again" },
    });
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("limits code sending per IP across different emails", async () => {
    const send = (i: number, ip: string) =>
      request(app)
        .post("/api/auth/password/forgot")
        .set("X-Forwarded-For", ip)
        .send({ email: `nobody${i}@example.com` });
    for (let i = 0; i < 10; i++) expect((await send(i, "203.0.113.7")).status).toBe(204);
    expect((await send(10, "203.0.113.7")).status).toBe(429);
    expect((await send(11, "203.0.113.8")).status).toBe(204);
  });
});

describe("an email nobody confirmed", () => {
  /** Someone signs up with an email they don't own and links their own Telegram to it. */
  async function squat() {
    const squatter = await signUp();
    await User.updateOne({ email: squatter.email }, { telegramId: "777" });
    return squatter;
  }

  async function expectLockedOut({ email, password, cookie }: Awaited<ReturnType<typeof squat>>) {
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie)).status).toBe(401);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(401);
    expect((await request(app).post("/api/auth/signin").send({ email, password })).status).toBe(
      401,
    );
    const user = await User.findOne({ email }).select("+passwordHash").orFail();
    expect(user.telegramId).toBeUndefined();
  }

  it("goes to whoever resets its password with a code", async () => {
    const squatter = await squat();
    await request(app).post("/api/auth/password/forgot").send({ email: squatter.email });
    const res = await request(app)
      .post("/api/auth/password/reset")
      .send({ email: squatter.email, code: lastCode(), password: "the real owner's secret" });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);

    await expectLockedOut(squatter);
    const signin = await request(app)
      .post("/api/auth/signin")
      .send({ email: squatter.email, password: "the real owner's secret" });
    expect(signin.status).toBe(200);
  });
});

describe("emailed codes", () => {
  const forgot = (email: string) => request(app).post("/api/auth/password/forgot").send({ email });
  const reset = (email: string, code: string) =>
    request(app)
      .post("/api/auth/password/reset")
      .send({ email, code, password: "a brand new secret" });

  it("answers 204 for an unknown email without sending anything", async () => {
    const res = await forgot("ghost@example.com");
    expect(res.status).toBe(204);
    expect(mailed).not.toHaveBeenCalled();
  });

  it("makes you wait 60 s before a new code", async () => {
    const { email } = await signUp();
    await forgot(email);
    const soon = await forgot(email);
    expect(soon.status).toBe(429);
    expect(soon.body.error.code).toBe("resend_wait");
    expect(Number(soon.headers["retry-after"])).toBeLessThanOrEqual(60);

    await EmailCode.updateOne({ email }, { sentAt: new Date(Date.now() - 61_000) });
    expect((await forgot(email)).status).toBe(204);
    expect(mailed).toHaveBeenCalledTimes(2);
  });

  it("takes a code once", async () => {
    const { email } = await signUp();
    await forgot(email);
    const code = lastCode();
    expect((await reset(email, code)).status).toBe(200);
    expect((await reset(email, code)).body.error.code).toBe("code_expired");
  });

  it("refuses an expired code", async () => {
    const { email } = await signUp();
    await forgot(email);
    await EmailCode.updateOne({ email }, { expiresAt: new Date(Date.now() - 1) });
    const res = await reset(email, lastCode());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("code_expired");
  });

  it("allows 5 tries, then refuses even the right code", async () => {
    const { email } = await signUp();
    await forgot(email);
    const right = lastCode();
    const wrong = right === "000000" ? "111111" : "000000";
    for (let left = 4; left >= 0; left--) {
      const res = await reset(email, wrong);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("wrong_code");
      if (left > 0) expect(res.body.error.message).toContain(`${left} tries left`);
    }
    const res = await reset(email, right);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("too_many_attempts");
  });

  it("refuses a malformed code", async () => {
    const res = await reset("a@example.com", "12ab");
    expect(res.status).toBe(400);
    expect(res.body.error.fields.code).toBe("Enter the 6-digit code");
  });
});

describe("email verification", () => {
  it("confirms the signed-in user's email with a code, in their language", async () => {
    const { email, cookie } = await signUp();
    await User.updateOne({ email }, { locale: "fa" });
    expect((await request(app).post("/api/auth/email/send").set("Cookie", cookie)).status).toBe(
      204,
    );
    expect(mailed.mock.lastCall?.[0].html).toContain('dir="rtl"');

    const res = await request(app)
      .post("/api/auth/email/verify")
      .set("Cookie", cookie)
      .send({ code: lastCode() });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);

    const again = await request(app).post("/api/auth/email/send").set("Cookie", cookie);
    expect(again.status).toBe(409);
  });

  it("needs a signed-in user", async () => {
    expect((await request(app).post("/api/auth/email/send")).status).toBe(401);
  });
});

describe("forgot password", () => {
  it("sets the new password and stops every old session", async () => {
    const { email, cookie: oldCookie } = await signUp();
    const other = cookies(
      await request(app)
        .post("/api/auth/signin")
        .send({ email, password: "correct horse battery" }),
    );

    expect((await request(app).post("/api/auth/password/forgot").send({ email })).status).toBe(204);
    expect(mailed.mock.lastCall?.[0].subject).toBe("Reset your Dukan password");
    const res = await request(app)
      .post("/api/auth/password/reset")
      .send({ email, code: lastCode(), password: "a brand new secret" });
    expect(res.status).toBe(200);

    for (const old of [oldCookie, other]) {
      expect((await request(app).get("/api/auth/me").set("Cookie", old)).status).toBe(401);
      expect((await request(app).post("/api/auth/refresh").set("Cookie", old)).status).toBe(401);
    }
    expect((await request(app).get("/api/auth/me").set("Cookie", cookies(res))).status).toBe(200);
    const signin = await request(app)
      .post("/api/auth/signin")
      .send({ email, password: "a brand new secret" });
    expect(signin.status).toBe(200);
  });

  it("refuses a weak new password before using the code", async () => {
    const res = await request(app)
      .post("/api/auth/password/reset")
      .send({ email: "a@example.com", code: "123456", password: "password123" });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.password).toBe("This password is too common");
  });
});

describe("code emails", () => {
  it("escapes the name and shows the code split in two", () => {
    const mail = codeEmail(
      "verify",
      "en",
      { name: "<b>Sara</b>", email: "s@example.com" },
      "482913",
    );
    expect(mail.subject).toBe("482 913 is your Dukan code");
    expect(mail.html).toContain("&#60;b&#62;Sara");
    expect(mail.html).not.toContain("<b>Sara");
  });

  it("exists in all four languages", () => {
    for (const locale of ["en", "fa", "ar", "ckb"] as const) {
      const mail = codeEmail("reset", locale, { name: "Sara", email: "s@example.com" }, "735204");
      expect(mail.html).toContain(`lang="${locale}"`);
      expect(mail.text).toContain("s@example.com");
    }
  });
});

describe("openapi", () => {
  it("documents the code routes", async () => {
    const res = await request(app).get("/api/openapi.json");
    for (const path of ["email/send", "email/verify", "password/forgot", "password/reset"]) {
      expect(res.body.paths).toHaveProperty(`/api/auth/${path}`);
    }
    // Code sign-in was taken off the site
    expect(res.body.paths).not.toHaveProperty("/api/auth/code/send");
  });
});
