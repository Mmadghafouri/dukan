import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Store } from "../stores/store.model.js";
import { Discount } from "./discount.model.js";

useTestDb();
const app = createApp();

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);

beforeAll(async () => {
  const store = await Store.create({ name: "TechHaus", owner: new Types.ObjectId() });
  const code = (code: string, extra: object) =>
    Discount.create({
      code,
      kind: "percent",
      percent: 10,
      startsAt: at(-5),
      showOnDeals: true,
      ...extra,
    });
  await code("NOEND10", {});
  await code("SOON15", { percent: 15, maxCents: 3000, endsAt: at(2) });
  await code("STORE5", {
    kind: "fixed",
    percent: undefined,
    amountCents: 500,
    minTotalCents: 5000,
    endsAt: at(9),
    scope: { kind: "store", id: store._id },
  });
  // Not shown: hidden, paused, ended, used up, not started
  await code("HIDDEN10", { showOnDeals: false });
  await code("PAUSED10", { active: false });
  await code("ENDED10", { startsAt: at(-9), endsAt: at(-1) });
  await code("USEDUP10", { maxUses: 3, usedCount: 3 });
  await code("LATER10", { startsAt: at(3) });
});

describe("GET /api/discounts/featured", () => {
  it("lists the codes shown on Deals that work now, ending soonest first", async () => {
    const res = await request(app).get("/api/discounts/featured");
    expect(res.status).toBe(200);
    expect(res.body.codes.map((c: { code: string }) => c.code)).toEqual([
      "SOON15",
      "STORE5",
      "NOEND10",
    ]);
    expect(res.body.codes[0]).toMatchObject({
      kind: "percent",
      percent: 15,
      maxCents: 3000,
      minTotalCents: 0,
      firstOrderOnly: false,
      scope: { kind: "cart" },
    });
    expect(res.body.codes[1]).toMatchObject({
      kind: "fixed",
      amountCents: 500,
      minTotalCents: 5000,
      scope: { kind: "store", name: "TechHaus" },
    });
    expect(res.body.codes[2].endsAt).toBeUndefined();
  });
});
