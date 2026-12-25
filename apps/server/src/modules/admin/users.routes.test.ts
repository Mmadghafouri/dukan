import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { sendMail } from "../../lib/mailer.js";
import { seedAccounts } from "../../seed/accounts.js";
import { useTestDb } from "../../test/db.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Session } from "../auth/session.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";

vi.mock("../../lib/mailer.js", () => ({ sendMail: vi.fn() }));
const mailed = vi.mocked(sendMail);

useTestDb();
const app = createApp();
const PASSWORD = "correct horse battery";

let owner: Types.ObjectId;
let sara: Types.ObjectId;
const as = (user: Types.ObjectId) => `${ACCESS_COOKIE}=${signAccessToken(String(user))}`;
const get = (path: string, user = owner) => request(app).get(path).set("Cookie", as(user));
const act = (path: string, user = owner, body: object = {}) =>
  request(app).post(`/api/admin/users${path}`).set("Cookie", as(user)).send(body);
const signIn = (email: string) =>
  request(app).post("/api/auth/signin").send({ email, password: PASSWORD });

/** A new account with a password, signed up like a visitor; returns its id and cookie. */
async function signUp(name: string, email: string) {
  const res = await request(app).post("/api/auth/signup").send({ name, email, password: PASSWORD });
  const cookie = (res.headers["set-cookie"] as unknown as string[])
    .map((c) => c.split(";")[0])
    .join("; ");
  return { id: (await User.findOne({ email }).orFail())._id, cookie };
}

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: PASSWORD });
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
  sara = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;
});
beforeEach(() => mailed.mockClear());

describe("GET /api/admin/users", () => {
  it("is for Super-admins only", async () => {
    expect((await request(app).get("/api/admin/users")).status).toBe(401);
    expect((await get("/api/admin/users", sara)).status).toBe(403);
  });

  it("searches by name or email and counts each type", async () => {
    const res = await get("/api/admin/users?q=karimi");
    expect(res.status).toBe(200);
    expect(res.body.users.map((u: { name: string }) => u.name)).toEqual(["Sara Karimi"]);
    const [row] = res.body.users;
    expect(row).toMatchObject({
      roles: ["user", "seller"],
      protected: true,
      blocked: false,
    });
    expect(res.body.counts).toMatchObject({ all: 1, sellers: 1, buyers: 0, admins: 0 });
  });

  it("filters by type", async () => {
    const sellers = await get("/api/admin/users?type=sellers");
    const store = await Store.create({ owner: sara, name: "Karimi Tech" });
    const withStore = (await get("/api/admin/users?type=sellers")).body.users.find(
      (u: { id: string }) => u.id === String(sara),
    );
    expect(withStore.store).toMatchObject({ id: String(store._id), name: "Karimi Tech" });
    await store.deleteOne();
    expect(sellers.body.users.every((u: { roles: string[] }) => u.roles.includes("seller"))).toBe(
      true,
    );
    const admins = await get("/api/admin/users?type=admins");
    expect(admins.body.users.map((u: { id: string }) => u.id)).toContain(String(owner));
    expect((await get("/api/admin/users?type=nobody")).status).toBe(400);
  });

  it("shows one account", async () => {
    const { id } = await signUp("Nour Ali", "nour@example.com");
    const res = await get(`/api/admin/users/${id}`);
    expect(res.body).toMatchObject({
      name: "Nour Ali",
      email: "nour@example.com",
      signedInWith: ["password"],
      orders: 0,
      protected: false,
    });
  });
});

describe("blocking", () => {
  it("needs a reason", async () => {
    const { id } = await signUp("No Reason", "noreason@example.com");
    const res = await act(`/${id}/block`, owner, { reason: "" });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.reason).toBe("3 to 200 characters");
  });

  it("ends the person's sessions and stops them signing in, until unblocked", async () => {
    const { id, cookie } = await signUp("Tariq Nouri", "tariq@example.com");
    expect(await Session.countDocuments({ userId: id })).toBe(1);

    const res = await act(`/${id}/block`, owner, { reason: "Fake reviews" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ blocked: true, blockReason: "Fake reviews" });
    expect(await Session.countDocuments({ userId: id })).toBe(0);
    // The access token they held stops working at once.
    expect((await request(app).get("/api/me").set("Cookie", cookie)).status).toBe(401);
    const refused = await signIn("tariq@example.com");
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("blocked");
    expect((await get("/api/admin/users?type=blocked")).body.users[0].name).toBe("Tariq Nouri");

    const unblocked = await act(`/${id}/unblock`);
    expect(unblocked.body).toMatchObject({ blocked: false });
    expect(unblocked.body.blockReason).toBeUndefined();
    expect((await signIn("tariq@example.com")).status).toBe(200);
  });

  it("refuses an admin's own account", async () => {
    const res = await act(`/${owner}/block`, owner, { reason: "Testing" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("own_account");
  });
});

describe("Super-admins managing each other", () => {
  it("lets a Super-admin demote and block another", async () => {
    const maya = await signUp("Maya Rahimi", "maya@example.com");
    const hana = await signUp("Hana Saleh", "hana@example.com");
    await User.updateMany({ _id: { $in: [maya.id, hana.id] } }, { $push: { roles: "superadmin" } });

    const res = await act(`/${hana.id}/demote`, maya.id);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual(["user"]);
    expect((await get("/api/admin/users", hana.id)).status).toBe(403);
    expect((await act(`/${hana.id}/block`, maya.id, { reason: "Left the team" })).status).toBe(200);
  });

  it("refuses demoting yourself", async () => {
    const res = await act(`/${owner}/demote`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("own_account");
  });

  it("protects the Owner admin and the demo accounts from other admins", async () => {
    const admin = await signUp("Second Admin", "second@example.com");
    await User.updateOne({ _id: admin.id }, { $push: { roles: "superadmin" } });
    for (const target of [owner, sara]) {
      for (const [path, body] of [
        ["block", { reason: "Testing" }],
        ["unblock", {}],
        ["demote", {}],
        ["password-reset", {}],
      ] as const) {
        const res = await act(`/${target}/${path}`, admin.id, body);
        expect(res.status, `${path} ${target}`).toBe(403);
        expect(res.body.error.code).toBe("protected_account");
      }
    }
    expect((await User.findById(owner).orFail()).roles).toContain("superadmin");
    expect(mailed).not.toHaveBeenCalled();
  });
});

describe("password reset link", () => {
  it("emails the person a reset code", async () => {
    const { id } = await signUp("Reza Karimi", "reza@example.com");
    mailed.mockClear();
    const res = await act(`/${id}/password-reset`);
    expect(res.status).toBe(204);
    expect(mailed).toHaveBeenCalledTimes(1);
    expect(mailed.mock.calls[0]![0].to).toContain("reza@example.com");
    // Asking again within a minute waits, as Forgot password does.
    expect((await act(`/${id}/password-reset`)).status).toBe(429);
  });

  it("answers 404 for an unknown account", async () => {
    expect((await act("/0123456789abcdef01234567/password-reset")).status).toBe(404);
  });
});
