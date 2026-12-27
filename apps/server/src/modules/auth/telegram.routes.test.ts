import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { useTestDb } from "../../test/db.js";
import { signedTelegram } from "../../test/telegram.js";
import { User } from "../users/user.model.js";

useTestDb();
const app = createApp();

const signed = signedTelegram;
const now = () => Math.floor(Date.now() / 1000);
let n = 1000;
const widgetData = (extra: object = {}) => ({
  id: ++n,
  first_name: "Sara",
  last_name: "Karimi",
  username: "sara_k",
  auth_date: now(),
  ...extra,
});
const signIn = (body: object) => request(app).post("/api/auth/telegram").send(body);

describe("POST /api/auth/telegram", () => {
  it("refuses a Telegram no account has connected, and makes no account", async () => {
    const res = await signIn(signed(widgetData()));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("telegram_not_linked");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await User.countDocuments()).toBe(0);
  });

  it("signs in the account that connected this Telegram", async () => {
    const data = widgetData();
    const sara = await User.create({ name: "Sara Karimi", telegramId: String(data.id) });
    const res = await signIn(signed(data));
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(String(sara._id));
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("keeps fields it doesn't know when checking the hash", async () => {
    const data = widgetData({ allows_write_to_pm: "true" });
    await User.create({ name: "Sara Karimi", telegramId: String(data.id) });
    const res = await signIn(signed(data));
    expect(res.status).toBe(200);
  });

  it("rejects a forged hash", async () => {
    const forged = { ...signed(widgetData()), id: 1 }; // someone else's id, the old hash
    expect((await signIn(forged)).status).toBe(401);
    const wrongBot = signed(widgetData(), "999:another-bot");
    expect((await signIn(wrongBot)).body.error.code).toBe("telegram_failed");
  });

  it("rejects data over a day old", async () => {
    const old = signed(widgetData({ auth_date: now() - 25 * 60 * 60 }));
    expect((await signIn(old)).status).toBe(401);
  });

  it("refuses a blocked account", async () => {
    const data = widgetData();
    await User.create({ name: "Blocked", telegramId: String(data.id), blocked: true });
    expect((await signIn(signed(data))).status).toBe(403);
  });

  it("answers 503 when Telegram is not set up", async () => {
    const token = env.TELEGRAM_BOT_TOKEN;
    env.TELEGRAM_BOT_TOKEN = undefined;
    const res = await signIn(signed(widgetData(), token));
    env.TELEGRAM_BOT_TOKEN = token;
    expect(res.status).toBe(503);
  });
});
