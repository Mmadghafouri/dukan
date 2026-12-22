import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { loadSettings, Settings } from "./settings.model.js";

useTestDb();
const app = createApp();

describe("GET /api/settings/public", () => {
  it("returns the seeded values", async () => {
    const res = await request(app).get("/api/settings/public");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      commissionPercent: 5,
      shippingFeeCents: 499,
      freeShippingFromCents: 5000,
    });
    expect(await loadSettings()).toMatchObject({ autoProcessing: true, autoProcessingSeconds: 10 });
  });

  it("keeps changed values and one document", async () => {
    await Settings.updateOne({ _id: "settings" }, { shippingFeeCents: 599 });
    await loadSettings();
    expect((await request(app).get("/api/settings/public")).body.shippingFeeCents).toBe(599);
    expect(await Settings.countDocuments()).toBe(1);
  });
});
