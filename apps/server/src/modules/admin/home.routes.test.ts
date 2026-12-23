import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedHome } from "../../seed/home.js";
import { useTestDb } from "../../test/db.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Product } from "../catalog/product.model.js";
import { HomeContent } from "../home/home.model.js";
import { User } from "../users/user.model.js";

useTestDb();
const app = createApp();

let owner: Types.ObjectId;
const cookie = () => `${ACCESS_COOKIE}=${signAccessToken(String(owner))}`;
const editor = () => request(app).get("/api/admin/home").set("Cookie", cookie());
const save = (body: object) =>
  request(app).put("/api/admin/home").set("Cookie", cookie()).send(body);
const publish = () => request(app).post("/api/admin/home/publish").set("Cookie", cookie());
const home = (lang = "en") => request(app).get("/api/home").set("Accept-Language", lang);

type Editable = {
  slides: { title: string; product: { id: string; slug: string }; on: boolean }[];
  sections: { type: string; category?: string; on: boolean }[];
  flashDeals: { endsAt: string; products: { id: string; slug: string }[] };
};
/** The editor's content as the PUT body it came from. */
const asBody = (c: Editable) => ({
  slides: c.slides.map((s) => ({ title: s.title, product: s.product.id, on: s.on })),
  sections: c.sections,
  flashDeals: { endsAt: c.flashDeals.endsAt, products: c.flashDeals.products.map((p) => p.id) },
});

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  await seedHome();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
});

describe("home page content", () => {
  it("shows the published page to edit when there is no draft", async () => {
    const res = await editor();
    expect(res.status).toBe(200);
    expect(res.body.unpublished).toBe(false);
    expect(res.body.slides).toHaveLength(3);
    expect(res.body.slides.every((s: { on: boolean }) => s.on)).toBe(true);
  });

  it("keeps changes in a draft until Publish, then Home shows them", async () => {
    const before = (await home()).body;
    const content: Editable = (await editor()).body;
    const [first, second, third] = content.slides;
    const body = asBody({
      ...content,
      // The second slide first with a new title, the first switched off, best sellers off.
      slides: [
        { ...second!, title: "Headphones from three sellers" },
        { ...first!, on: false },
        third!,
      ],
      sections: content.sections.map((s) => (s.type === "best_sellers" ? { ...s, on: false } : s)),
      flashDeals: { ...content.flashDeals, products: content.flashDeals.products.slice(0, 2) },
    });

    const saved = await save(body);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(saved.body.unpublished).toBe(true);
    expect(saved.body.slides[0].title).toBe("Headphones from three sellers");
    // Home still shows the published version.
    expect((await home()).body).toEqual(before);

    const published = await publish();
    expect(published.status).toBe(200);
    expect(published.body.unpublished).toBe(false);
    expect(await HomeContent.exists({ _id: "draft" })).toBeNull();

    const after = (await home()).body;
    expect(after.slides.map((s: { title: string }) => s.title)).toEqual([
      "Headphones from three sellers",
      before.slides[2].title,
    ]);
    expect(after.sections.map((s: { type: string }) => s.type)).not.toContain("best_sellers");
    expect(after.sections).toHaveLength(before.sections.length - 1);
    expect(after.flashDeals.products.length).toBeLessThanOrEqual(2);
    // The editor still lists what is switched off.
    const edited = (await editor()).body;
    expect(edited.slides[1]).toMatchObject({ on: false, product: { id: first!.product.id } });
  });

  it("keeps a slide's other languages while its title stays", async () => {
    const fa = (await home("fa")).body.slides.at(-1).title;
    await save(asBody((await editor()).body));
    await publish();
    expect((await home("fa")).body.slides.at(-1).title).toBe(fa);
  });

  it("has nothing to publish without changes", async () => {
    const res = await publish();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("nothing_to_publish");
  });

  it("refuses products and categories that do not exist", async () => {
    const body = asBody((await editor()).body);
    const missing = "0123456789abcdef01234567";
    const badSlide = await save({
      ...body,
      slides: [{ title: "Gone", product: missing, on: true }],
    });
    expect(badSlide.status).toBe(400);
    expect(badSlide.body.error.fields.slides).toBe("Pick products from the catalog");
    const rail = [...body.sections, { type: "category_rail", category: "spaceships", on: true }];
    expect((await save({ ...body, sections: rail })).body.error.fields.sections).toBe(
      "Pick categories from the catalog",
    );
    const noCategory = [...body.sections, { type: "category_rail", on: true }];
    expect((await save({ ...body, sections: noCategory })).status).toBe(400);
    expect(await HomeContent.exists({ _id: "draft" })).toBeNull();
    expect(await Product.exists({ _id: missing })).toBeNull();
  });

  it("is for Super-admins only", async () => {
    const sara = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;
    const res = await request(app)
      .get("/api/admin/home")
      .set("Cookie", `${ACCESS_COOKIE}=${signAccessToken(String(sara))}`);
    expect(res.status).toBe(403);
  });
});
