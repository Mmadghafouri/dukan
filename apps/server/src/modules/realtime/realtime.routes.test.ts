import { createHmac } from "node:crypto";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { userChannel } from "../../lib/pusher.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";

useTestDb();
const app = createApp();

let cookie = "";
let me = "";
let other = "";

async function signUp(email: string) {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara Karimi", email, password: "correct horse battery" });
  return {
    id: res.body.user.id as string,
    cookie: (res.headers["set-cookie"] as unknown as string[])
      .map((c) => c.split(";")[0])
      .join("; "),
  };
}

beforeAll(async () => {
  ({ id: me, cookie } = await signUp("sara@example.com"));
  ({ id: other } = await signUp("ali@example.com"));
});

// As pusher-js sends it: form-encoded
const auth = (channel: string, as = cookie) =>
  request(app)
    .post("/api/realtime/auth")
    .set("Cookie", as)
    .type("form")
    .send({ socket_id: "1234.5678", channel_name: channel });

describe("POST /api/realtime/auth", () => {
  it("signs the user's own channel", async () => {
    const res = await auth(userChannel(me));
    expect(res.status).toBe(200);
    const signature = createHmac("sha256", "test-secret")
      .update(`1234.5678:${userChannel(me)}`)
      .digest("hex");
    expect(res.body).toEqual({ auth: `test-key:${signature}` });
  });

  it("refuses another user's channel", async () => {
    const res = await auth(userChannel(other));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  it("refuses any other channel name", async () => {
    expect((await auth("private-admin")).status).toBe(403);
    expect((await auth(`presence-user-${me}`)).status).toBe(403);
  });

  it("needs a signed-in, unblocked user", async () => {
    expect((await auth(userChannel(me), "")).status).toBe(401);
    await User.updateOne({ _id: me }, { blocked: true });
    expect((await auth(userChannel(me))).status).toBe(403);
    await User.updateOne({ _id: me }, { blocked: false });
  });

  it("checks the socket id", async () => {
    const res = await request(app)
      .post("/api/realtime/auth")
      .set("Cookie", cookie)
      .type("form")
      .send({ socket_id: "x", channel_name: userChannel(me) });
    expect(res.status).toBe(400);
  });
});
