import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Category } from "../catalog/category.model.js";
import { Discount } from "../discounts/discount.model.js";
import { User } from "../users/user.model.js";
import { stateOf } from "./discounts.routes.js";

useTestDb();
const app = createApp();

let owner: Types.ObjectId;
const cookie = () => `${ACCESS_COOKIE}=${signAccessToken(String(owner))}`;
const create = (body: object) =>
  request(app).post("/api/admin/discounts").set("Cookie", cookie()).send(body);
const edit = (id: string, body: object) =>
  request(app).patch(`/api/admin/discounts/${id}`).set("Cookie", cookie()).send(body);
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

let n = 0;
const percentCode = (extra: object = {}) => ({
  code: `CODE${++n}`,
  kind: "percent",
  percent: 10,
  maxCents: 5000,
  ...extra,
});

/** The fields a refused form names. */
const refused = async (res: request.Response) => {
  expect(res.status, JSON.stringify(res.body)).toBe(400);
  return res.body.error.fields as Record<string, string>;
};

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
});

describe("POST /api/admin/discounts", () => {
  it("makes a code, upper-cased, active from now", async () => {
    const res = await create({ ...percentCode(), code: "save10" });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({
      code: "SAVE10",
      kind: "percent",
      percent: 10,
      maxCents: 5000,
      scope: { kind: "cart" },
      state: "active",
      usedCount: 0,
      costCents: 0,
      active: true,
    });
  });

  it("refuses a code that is not 4 to 16 letters or numbers, or exists already", async () => {
    expect((await refused(await create(percentCode({ code: "AB1" })))).code).toBe(
      "Use 4 to 16 letters or numbers for the code",
    );
    expect((await refused(await create(percentCode({ code: "SAVE-10" })))).code).toBeDefined();
    expect((await refused(await create(percentCode({ code: "SAVE10" })))).code).toBe(
      "SAVE10 already exists. Pick another code",
    );
  });

  it("checks the amount against the type", async () => {
    expect((await refused(await create(percentCode({ percent: undefined })))).percent).toBe(
      "Enter how much it takes off",
    );
    expect((await refused(await create(percentCode({ percent: 101 })))).percent).toBe("1% to 100%");
    expect(
      (await refused(await create(percentCode({ amountCents: 500 })))).amountCents,
    ).toBeDefined();
    const fixed = { code: "FIVE5", kind: "fixed", amountCents: 500 };
    expect((await refused(await create({ ...fixed, maxCents: 100 }))).maxCents).toBe(
      "Only for percent codes",
    );
    expect((await refused(await create({ ...fixed, amountCents: 0 }))).amountCents).toBe(
      "More than $0",
    );
    expect((await create(fixed)).status).toBe(201);
  });

  it("needs what a scoped code applies to, and that it exists", async () => {
    const category = await Category.findOne({ slug: "audio" }).orFail();
    expect(
      (await refused(await create(percentCode({ scope: { kind: "category" } }))))["scope.id"],
    ).toBe("Pick a category");
    const missing = { kind: "store", id: "0123456789abcdef01234567" };
    expect((await refused(await create(percentCode({ scope: missing }))))["scope.id"]).toBe(
      "Pick a store",
    );
    const res = await create(
      percentCode({ scope: { kind: "category", id: String(category._id) } }),
    );
    expect(res.status).toBe(201);
    expect(res.body.scope).toMatchObject({ kind: "category", name: "Audio" });
  });

  it("checks dates and use limits", async () => {
    expect(
      (await refused(await create(percentCode({ startsAt: at(2), endsAt: at(1) })))).endsAt,
    ).toBe("The end must be after the start");
    expect(
      (await refused(await create(percentCode({ maxUses: 5, maxUsesPerUser: 6 })))).maxUsesPerUser,
    ).toBe("Not more than the total uses");
    expect((await refused(await create(percentCode({ maxUses: 0 })))).maxUses).toBe("At least 1");
  });
});

describe("PATCH /api/admin/discounts/:id", () => {
  it("pauses and resumes, leaving the other terms", async () => {
    const category = await Category.findOne({ slug: "audio" }).orFail();
    const made = await create(
      percentCode({ scope: { kind: "category", id: String(category._id) }, minTotalCents: 2000 }),
    );
    const paused = await edit(made.body.id, { active: false });
    expect(paused.status).toBe(200);
    expect(paused.body).toMatchObject({
      state: "paused",
      scope: { kind: "category" },
      minTotalCents: 2000,
    });
    expect((await edit(made.body.id, { active: true })).body.state).toBe("active");
  });

  it("shows a code on Deals only when switched on", async () => {
    const made = await create(percentCode());
    expect(made.body.showOnDeals).toBe(false);
    const shown = await edit(made.body.id, { showOnDeals: true });
    expect(shown.body).toMatchObject({ showOnDeals: true, state: "active", percent: 10 });
    expect((await create(percentCode({ showOnDeals: true }))).body.showOnDeals).toBe(true);
  });

  it("applies the form rules to the code as it will be", async () => {
    const made = await create(percentCode());
    // Switching to a fixed amount needs the percent and cap cleared.
    expect(
      (await refused(await edit(made.body.id, { kind: "fixed", amountCents: 500 }))).percent,
    ).toBe("A fixed code has no percent");
    const fixed = await edit(made.body.id, {
      kind: "fixed",
      amountCents: 500,
      percent: null,
      maxCents: null,
    });
    expect(fixed.status).toBe(200);
    expect(fixed.body).toMatchObject({ kind: "fixed", amountCents: 500 });
    expect(fixed.body.percent).toBeUndefined();

    await Discount.updateOne({ _id: made.body.id }, { usedCount: 8 });
    expect((await refused(await edit(made.body.id, { maxUses: 5 }))).maxUses).toBe(
      "It was used 8 times already",
    );
  });

  it("answers 404 for an unknown code", async () => {
    expect((await edit("0123456789abcdef01234567", { active: false })).status).toBe(404);
  });
});

describe("GET /api/admin/discounts", () => {
  it("counts each state and filters by it", async () => {
    await create(percentCode({ code: "LATER20", startsAt: at(3) }));
    await create(percentCode({ code: "AUTUMN25", startsAt: at(-60), endsAt: at(-20) }));
    const res = await request(app).get("/api/admin/discounts").set("Cookie", cookie());
    expect(res.status).toBe(200);
    const stateOfCode = (code: string) =>
      res.body.codes.find((c: { code: string }) => c.code === code)?.state;
    expect(stateOfCode("LATER20")).toBe("scheduled");
    expect(stateOfCode("AUTUMN25")).toBe("ended");
    expect(res.body.counts.all).toBe(res.body.codes.length);
    const ended = await request(app)
      .get("/api/admin/discounts?state=ended")
      .set("Cookie", cookie());
    expect(ended.body.codes.map((c: { code: string }) => c.code)).toEqual(["AUTUMN25"]);
  });

  it("ends a code whose uses ran out", () => {
    const base = { active: true, startsAt: new Date(Date.now() - DAY), usedCount: 250 };
    expect(stateOf({ ...base, maxUses: 250 })).toBe("ended");
    expect(stateOf({ ...base, maxUses: 251 })).toBe("active");
  });
});
