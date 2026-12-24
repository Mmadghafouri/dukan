import express from "express";
import request, { type Response } from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { errorHandler } from "../../middleware/errors.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";
import { Session } from "./session.model.js";
import { signAccessToken, verifyAccessToken } from "./session.js";

useTestDb();
const app = createApp();

/** The `name=value` pairs a response set, ready for a Cookie header (Secure cookies aren't replayed over http). */
function cookies(res: Response) {
  const set = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (set ?? []).map((c) => c.split(";")[0]).join("; ");
}

let n = 0;
async function signUp(password = "correct horse battery") {
  const email = `user${++n}@example.com`;
  const res = await request(app).post("/api/auth/signup").send({ name: "Sara", email, password });
  expect(res.status).toBe(201);
  return { email, password, res, cookie: cookies(res) };
}

describe("POST /api/auth/signup", () => {
  it("creates the user, signs them in with httpOnly Secure cookies", async () => {
    const { res, email } = await signUp();
    expect(res.body.user).toMatchObject({ email, roles: ["user"], emailVerified: false });
    expect(res.body.user).not.toHaveProperty("passwordHash");
    const set = (res.headers["set-cookie"] as unknown as string[]).join("\n");
    expect(set).toMatch(
      /access_token=.+Max-Age=900; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax/,
    );
    expect(set).toMatch(
      /refresh_token=.+Max-Age=2592000; Path=\/api\/auth; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax/,
    );
  });

  it("refuses a short password and a common one", async () => {
    const short = await request(app)
      .post("/api/auth/signup")
      .send({ name: "A", email: "a@example.com", password: "Ab1!" });
    expect(short.status).toBe(400);
    expect(short.body.error.fields.password).toBe("Use at least 8 characters");

    const common = await request(app)
      .post("/api/auth/signup")
      .send({ name: "A", email: "a@example.com", password: "Password123" });
    expect(common.status).toBe(400);
    expect(common.body.error.fields.password).toBe("This password is too common");
  });

  it("refuses an email that already has an account", async () => {
    const { email } = await signUp();
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ name: "B", email: email.toUpperCase(), password: "another long one" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("email_taken");
  });
});

describe("POST /api/auth/signin", () => {
  it("signs in with the right password", async () => {
    const { email, password } = await signUp();
    const res = await request(app).post("/api/auth/signin").send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(cookies(res)).toContain("access_token=");
  });

  it("gives the same 401 for a wrong password and an unknown email", async () => {
    const { email } = await signUp();
    const wrong = await request(app)
      .post("/api/auth/signin")
      .send({ email, password: "nope nope" });
    const unknown = await request(app)
      .post("/api/auth/signin")
      .send({ email: "ghost@example.com", password: "nope nope" });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe("wrong_credentials");
  });

  it("refuses a blocked account", async () => {
    const { email, password } = await signUp();
    await User.updateOne({ email }, { blocked: true });
    const res = await request(app).post("/api/auth/signin").send({ email, password });
    expect(res.status).toBe(403);
  });
});

describe("GET /api/auth/me", () => {
  it("is 401 without cookies", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthorized");
  });

  it("returns the user with cookies and records lastActiveAt", async () => {
    const { cookie, email } = await signUp();
    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect((await User.findOne({ email }))?.lastActiveAt).toBeInstanceOf(Date);
  });

  it("writes lastActiveAt at most once an hour", async () => {
    const { cookie, email } = await signUp();
    const recent = new Date(Date.now() - 30 * 60 * 1000);
    await User.updateOne({ email }, { lastActiveAt: recent });
    await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect((await User.findOne({ email }))?.lastActiveAt).toEqual(recent);
  });

  it("is 401 with a forged or expired access token", async () => {
    const { res } = await signUp();
    const id = res.body.user.id as string;
    // A longer expiry with the real signature: the signature no longer matches the payload.
    const signature = signAccessToken(id).split(".")[1];
    const payload = Buffer.from(JSON.stringify({ sub: id, exp: Date.now() + 1e9 }));
    const forged = `${payload.toString("base64url")}.${signature}`;
    const expired = signAccessToken(id, Date.now() - 16 * 60 * 1000);
    for (const token of [forged, expired, "garbage"]) {
      const me = await request(app).get("/api/auth/me").set("Cookie", `access_token=${token}`);
      expect(me.status).toBe(401);
    }
    expect(verifyAccessToken(signAccessToken(id))?.userId).toBe(id);
  });
});

describe("requireRole", () => {
  const guarded = express()
    .get("/admin", requireAuth, requireRole("superadmin"), (_req, res) => {
      res.json({ ok: true });
    })
    .use(errorHandler);

  it("is 403 without the role and lets the role through", async () => {
    const { cookie, email } = await signUp();
    expect((await request(guarded).get("/admin").set("Cookie", cookie)).status).toBe(403);
    await User.updateOne({ email }, { $push: { roles: "superadmin" } });
    expect((await request(guarded).get("/admin").set("Cookie", cookie)).status).toBe(200);
  });
});

describe("POST /api/auth/refresh", () => {
  it("rotates: the new refresh token works, in the same family", async () => {
    const { cookie, res } = await signUp();
    const first = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(first.status).toBe(204);
    const next = cookies(first);
    expect(next).toContain("refresh_token=");
    expect(next).not.toBe(cookie);

    const second = await request(app).post("/api/auth/refresh").set("Cookie", next);
    expect(second.status).toBe(204);
    const sessions = await Session.find({ userId: res.body.user.id });
    expect(sessions).toHaveLength(3);
    expect(new Set(sessions.map((s) => s.family)).size).toBe(1);
    expect(sessions.filter((s) => !s.rotatedAt)).toHaveLength(1);
  });

  it("revokes the whole family when an old refresh token is reused", async () => {
    const { cookie } = await signUp();
    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    const current = cookies(rotated);

    const reuse = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(reuse.status).toBe(401);
    // The thief's reuse also ends the real user's newest token.
    const after = await request(app).post("/api/auth/refresh").set("Cookie", current);
    expect(after.status).toBe(401);
  });

  it("is 401 without a refresh cookie", async () => {
    expect((await request(app).post("/api/auth/refresh")).status).toBe(401);
  });
});

describe("POST /api/auth/signout", () => {
  it("ends the session and clears the cookies", async () => {
    const { cookie } = await signUp();
    const res = await request(app).post("/api/auth/signout").set("Cookie", cookie);
    expect(res.status).toBe(204);
    expect(cookies(res)).toMatch(/access_token=; refresh_token=/);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(401);
  });

  it("works without cookies", async () => {
    expect((await request(app).post("/api/auth/signout")).status).toBe(204);
  });
});

describe("GET /api/auth/session", () => {
  it("answers 200 with no user for a visitor, so nothing logs a 401", async () => {
    const res = await request(app).get("/api/auth/session");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null, canRefresh: false });
  });

  it("returns the user behind a valid access cookie", async () => {
    const { cookie, email } = await signUp();
    const res = await request(app).get("/api/auth/session").set("Cookie", cookie);
    expect(res.body).toMatchObject({ user: { email }, canRefresh: false });
  });

  it("says to refresh when only the refresh cookie is left, and rotates nothing itself", async () => {
    const { cookie } = await signUp();
    const refreshOnly = cookie
      .split("; ")
      .filter((c) => c.startsWith("refresh_token="))
      .join("; ");
    const res = await request(app).get("/api/auth/session").set("Cookie", refreshOnly);
    expect(res.body).toEqual({ user: null, canRefresh: true });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect((await request(app).post("/api/auth/refresh").set("Cookie", refreshOnly)).status).toBe(
      204,
    );
  });

  it("gives no user for a blocked account", async () => {
    const { cookie, email } = await signUp();
    await User.updateOne({ email }, { blocked: true });
    const res = await request(app).get("/api/auth/session").set("Cookie", cookie);
    expect(res.body.user).toBeNull();
  });
});

describe("openapi", () => {
  it("documents every auth route", async () => {
    const res = await request(app).get("/api/openapi.json");
    for (const path of ["signup", "signin", "signout", "refresh", "session", "me"]) {
      expect(res.body.paths).toHaveProperty(`/api/auth/${path}`);
    }
    expect(res.body.components.schemas).toHaveProperty("User");
  });
});
