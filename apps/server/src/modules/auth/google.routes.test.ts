import request, { type Response } from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";

useTestDb();
const app = createApp();

afterEach(() => {
  vi.unstubAllGlobals();
});

function cookies(res: Response) {
  const set = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (set ?? []).map((c) => c.split(";")[0]).join("; ");
}

/** Makes Google's token endpoint answer with an ID token holding these claims. */
function googleAnswers(claims: object) {
  const payload = Buffer.from(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...claims,
    }),
  ).toString("base64url");
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ id_token: `header.${payload}.signature` }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** Starts sign-in, then comes back from Google with a code and the matching state. */
async function comeBack(signedIn = "", link = false) {
  const start = await request(app)
    .get(`/api/auth/google${link ? "?link=1" : ""}`)
    .set("Cookie", signedIn);
  const state = new URL(start.headers.location as string).searchParams.get("state");
  return request(app)
    .get(`/api/auth/google/callback?code=abc&state=${state}`)
    .set("Cookie", [signedIn, cookies(start)].filter(Boolean).join("; "));
}

/** Signs up with a password and returns the cookies. */
async function signUp(email: string) {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email, password: "correct horse battery" });
  return cookies(res);
}

let n = 0;

describe("GET /api/auth/google", () => {
  it("sends the browser to Google with a state it remembers in a cookie", async () => {
    const res = await request(app).get("/api/auth/google");
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location as string);
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("client_id")).toBe(env.GOOGLE_CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/auth/google/callback",
    );
    expect(cookies(res)).toBe(`google_state=${url.searchParams.get("state")}`);
  });

  it("sends users back when Google is not set up", async () => {
    const id = env.GOOGLE_CLIENT_ID;
    env.GOOGLE_CLIENT_ID = undefined;
    const res = await request(app).get("/api/auth/google");
    env.GOOGLE_CLIENT_ID = id;
    expect(res.headers.location).toBe("/signin?error=google_off");
  });
});

describe("GET /api/auth/google/callback", () => {
  it("creates the user on first sign-in and finds them the next time", async () => {
    const sub = `g${++n}`;
    const fetch = googleAnswers({
      sub,
      email: `Google${n}@Example.com`,
      email_verified: true,
      name: "Sara Karimi",
    });

    const first = await comeBack();
    expect(first.status).toBe(302);
    expect(first.headers.location).toBe("/");
    expect(cookies(first)).toMatch(/access_token=.+refresh_token=/);
    const body = new URLSearchParams(fetch.mock.lastCall![1]!.body as string);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("abc");

    const me = await request(app).get("/api/me").set("Cookie", cookies(first));
    expect(me.body.user).toMatchObject({
      name: "Sara Karimi",
      email: `google${n}@example.com`,
      emailVerified: true,
    });

    expect((await comeBack()).headers.location).toBe("/");
    expect(await User.countDocuments({ googleId: sub })).toBe(1);
  });

  it("refuses a state that doesn't match the cookie", async () => {
    googleAnswers({ sub: `g${++n}` });
    const start = await request(app).get("/api/auth/google");
    const res = await request(app)
      .get("/api/auth/google/callback?code=abc&state=forged")
      .set("Cookie", cookies(start));
    expect(res.headers.location).toBe("/signin?error=google_failed");
  });

  it("refuses an ID token made for another app", async () => {
    googleAnswers({ sub: `g${++n}`, aud: "someone-else" });
    expect((await comeBack()).headers.location).toBe("/signin?error=google_failed");
  });

  it("says cancelled when the user backs out at Google", async () => {
    const res = await request(app).get("/api/auth/google/callback?error=access_denied");
    expect(res.headers.location).toBe("/signin?error=google_cancelled");
  });

  it("links Google to an account whose email is confirmed", async () => {
    const email = `linked${++n}@example.com`;
    const cookie = await signUp(email);
    await User.updateOne({ email }, { emailVerified: true });
    googleAnswers({ sub: `g${n}`, email, email_verified: true });

    const res = await comeBack();
    expect(res.headers.location).toBe("/");
    const me = await request(app).get("/api/me").set("Cookie", cookies(res));
    const before = await request(app).get("/api/me").set("Cookie", cookie);
    expect(me.body.user.id).toBe(before.body.user.id);
    expect(me.body.google).toBe(true);
  });

  it("refuses an email whose account never confirmed it", async () => {
    const email = `taken${++n}@example.com`;
    await User.create({ name: "Sara", email });
    googleAnswers({ sub: `g${n}`, email, email_verified: true });
    expect((await comeBack()).headers.location).toBe("/signin?error=email_taken");
  });

  it("refuses a blocked account", async () => {
    const sub = `g${++n}`;
    await User.create({ name: "Blocked", googleId: sub, blocked: true });
    googleAnswers({ sub });
    expect((await comeBack()).headers.location).toBe("/signin?error=blocked");
  });
});

describe("linking Google from the profile", () => {
  it("links Google to the signed-in account", async () => {
    const cookie = await signUp(`profile${++n}@example.com`);
    googleAnswers({ sub: `g${n}`, email: `other${n}@gmail.com`, email_verified: true });
    const res = await comeBack(cookie, true);
    expect(res.headers.location).toBe("/account/profile?linked=google");
    expect((await request(app).get("/api/me").set("Cookie", cookie)).body.google).toBe(true);
  });

  it("refuses a Google account another user already has", async () => {
    const sub = `g${++n}`;
    await User.create({ name: "Owner", googleId: sub });
    const cookie = await signUp(`second${n}@example.com`);
    googleAnswers({ sub });
    expect((await comeBack(cookie, true)).headers.location).toBe(
      "/account/profile?error=google_in_use",
    );
  });

  it("sends a signed-out browser to sign in", async () => {
    googleAnswers({ sub: `g${++n}` });
    expect((await comeBack("", true)).headers.location).toBe("/signin?error=signed_out");
  });
});
