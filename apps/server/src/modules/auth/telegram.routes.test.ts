import { createHash, createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";

useTestDb();
const app = createApp();

/** Signs the fields the way Telegram does (core.telegram.org/widgets/login#checking-authorization). */
function signed(fields: Record<string, string | number>, token = env.TELEGRAM_BOT_TOKEN!) {
  const checkString = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const key = createHash("sha256").update(token).digest();
  return { ...fields, hash: createHmac("sha256", key).update(checkString).digest("hex") };
}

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
  it("creates the user on first sign-in and finds them the next time", async () => {
    const data = widgetData();
    const first = await signIn(signed(data));
    expect(first.status).toBe(200);
    expect(first.body.user).toMatchObject({ name: "Sara Karimi", email: null });
    expect(first.headers["set-cookie"]).toBeDefined();

    const again = await signIn(signed({ ...data, auth_date: now() }));
    expect(again.body.user.id).toBe(first.body.user.id);
    expect(await User.countDocuments({ telegramId: String(data.id) })).toBe(1);
  });

  it("keeps fields it doesn't know when checking the hash", async () => {
    const res = await signIn(signed(widgetData({ allows_write_to_pm: "true" })));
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
