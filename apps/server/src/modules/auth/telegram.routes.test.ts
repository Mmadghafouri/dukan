import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { useTestDb } from "../../test/db.js";
import { forgedTelegram, signedTelegram, useTelegramKeys } from "../../test/telegram.js";
import { User } from "../users/user.model.js";

useTestDb();
useTelegramKeys();
const app = createApp();

let n = 1000;
const signIn = (body: object) => request(app).post("/api/auth/telegram").send(body);
const connected = async (id: number) =>
  User.create({ name: "Sara Karimi", telegramId: String(id) });

describe("POST /api/auth/telegram", () => {
  it("refuses a Telegram no account has connected, and makes no account", async () => {
    const res = await signIn(signedTelegram(++n));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("telegram_not_linked");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await User.countDocuments()).toBe(0);
  });

  it("signs in the account that connected this Telegram", async () => {
    const sara = await connected(++n);
    const res = await signIn(signedTelegram(n));
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(String(sara._id));
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects a token Telegram did not sign", async () => {
    await connected(++n);
    const forged = await signIn(forgedTelegram(n));
    expect(forged.status).toBe(401);
    expect(forged.body.error.code).toBe("telegram_failed");
    expect((await signIn({ id_token: "not.a.token" })).status).toBe(401);
  });

  it("rejects a token for another bot, from another issuer, or expired", async () => {
    await connected(++n);
    const past = Math.floor(Date.now() / 1000) - 60;
    const bad = [{ aud: "999" }, { iss: "https://evil.example" }, { exp: past }, { id: "" }];
    for (const claims of bad) {
      expect((await signIn(signedTelegram(n, claims))).status).toBe(401);
    }
  });

  it("refuses a blocked account", async () => {
    await User.create({ name: "Blocked", telegramId: String(++n), blocked: true });
    expect((await signIn(signedTelegram(n))).status).toBe(403);
  });

  it("answers 503 when Telegram is not set up", async () => {
    const body = signedTelegram(++n);
    const token = env.TELEGRAM_BOT_TOKEN;
    env.TELEGRAM_BOT_TOKEN = undefined;
    const res = await signIn(body);
    env.TELEGRAM_BOT_TOKEN = token;
    expect(res.status).toBe(503);
  });
});
