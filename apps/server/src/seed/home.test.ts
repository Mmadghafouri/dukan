import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Offer } from "../modules/stores/offer.model.js";
import { HomeContent } from "../modules/home/home.model.js";
import { Product } from "../modules/catalog/product.model.js";
import { PopularSearch } from "../modules/search/popular-search.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";
import { seedHome, seedPopularSearches } from "./home.js";

// The store page and the home page, on the demo data.
useTestDb();
const app = createApp();
const get = (path: string, locale = "en") => request(app).get(path).set("Accept-Language", locale);

describe("GET /api/home", () => {
  it("is 404 before anything is published", async () => {
    expect((await get("/api/home")).status).toBe(404);
  });
});

describe("with the demo data", () => {
  beforeAll(async () => {
    await seedAccounts({
      name: "Owner",
      email: "owner@example.com",
      password: "a-long-owner-pass",
    });
    await seedCatalog();
    await seedHome();
    await seedPopularSearches();
  });

  it("gives TechHaus's card, trust figures, categories and brands", async () => {
    const res = await get("/api/stores/techhaus");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      slug: "techhaus",
      name: "TechHaus",
      city: "Erbil",
      startedAt: "2023-03-01T00:00:00.000Z",
      description: expect.stringContaining("family electronics shop"),
      warrantyMonths: 12,
      trust: {
        rating: 4.8,
        ratingCount: 2316,
        happyPercent: 96,
        handlingDays: 1,
        soldCount: 1940,
        replyHours: 2,
      },
    });

    type Counted = { value: string; slug: string; count: number };
    const { categories, brands, productCount } = res.body as {
      categories: Counted[];
      brands: Counted[];
      productCount: number;
    };
    // The level below the departments: no "electronics" and no "smartphones".
    expect(categories.map((c) => c.value).sort()).toEqual([
      "accessories",
      "audio",
      "laptops",
      "phones",
      "wearables",
    ]);
    const sum = (list: Counted[]) => list.reduce((n, { count }) => n + count, 0);
    expect(sum(categories)).toBe(productCount);
    expect(sum(brands)).toBe(productCount);
    expect(categories.map((c) => c.count)).toEqual(
      categories.map((c) => c.count).sort((a, b) => b - a),
    );
    const listed = await get("/api/products?store=techhaus");
    expect(listed.body.total).toBe(productCount);

    const fa = await get("/api/stores/techhaus", "fa");
    expect(fa.body.description).toContain("فروشگاه خانوادگی");
    expect(fa.body.categories).toContainEqual(expect.objectContaining({ label: "گوشی موبایل" }));
  });

  it("gives every category with products the picture of a best seller in it", async () => {
    type Node = { slug: string; count: number; image?: string; children: Node[] };
    const { categories } = (await get("/api/categories")).body as { categories: Node[] };
    const all = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...all(n.children)]);
    expect(all(categories).filter((n) => n.count > 0 && !n.image)).toEqual([]);
    const { products } = (await get("/api/products?category=laptops&sort=best_selling")).body;
    expect(all(categories).find((n) => n.slug === "laptops")?.image).toBe(products[0].image);
  });

  it("is 404 for a store that does not exist", async () => {
    expect((await get("/api/stores/nobody")).status).toBe(404);
  });

  it("returns the home sections in order", async () => {
    const res = await get("/api/home");
    expect(res.status).toBe(200);
    expect(
      res.body.sections.map((s: { type: string; category?: string }) => s.category ?? s.type),
    ).toEqual([
      "categories",
      "trust",
      "flash_deals",
      "best_sellers",
      "fashion",
      "used_deals",
      "new_arrivals",
      "phones",
      "laptops",
      "audio",
      "recently_viewed",
      "top_brands",
    ]);
  });

  it("returns the slides with a price tag for each state", async () => {
    const { slides } = (await get("/api/home")).body;
    expect(slides.map((s: { product: { slug: string } }) => s.product.slug)).toEqual([
      "nova-x12-pro",
      "aurel-studio-wireless-headphones",
      "kite-air-14-laptop",
    ]);
    expect(slides[0]).toMatchObject({
      title: "Same phone. Four sellers. You choose.",
      priceTags: [
        { priceCents: 89900, condition: "new" },
        { priceCents: 72000, condition: "used", grade: "like_new" },
        { priceCents: 64000, condition: "used", grade: "good" },
      ],
    });
    // Each title names as many sellers as the product's card counts.
    const named = { Three: 3, Four: 4 };
    for (const { title, product } of slides) {
      const word = title.match(/(\w+) sellers/)[1] as keyof typeof named;
      expect(named[word]).toBe(product.sellerCount);
    }
    const prices = (slide: { priceTags: { priceCents: number }[] }) =>
      slide.priceTags.map((tag) => tag.priceCents);
    expect(prices(slides[1])).toEqual([24900, 18900, 15400]);
    expect(prices(slides[2])).toEqual([114900, 89900, 82000]);
    expect((await get("/api/home", "fa")).body.slides[0].title).toContain("چهار فروشنده");
  });

  it("returns discounted flash deals in order until they end", async () => {
    const { flashDeals } = (await get("/api/home")).body;
    expect(new Date(flashDeals.endsAt).getTime()).toBeGreaterThan(Date.now());
    expect(flashDeals.products).toHaveLength(6);
    expect(flashDeals.products[0].slug).toBe("nova-x12-pro");
    for (const { offer } of flashDeals.products) {
      expect(offer.compareAtCents).toBeGreaterThan(offer.priceCents);
    }

    await HomeContent.updateOne({ _id: "home" }, { "flashDeals.endsAt": new Date(0) });
    expect((await get("/api/home")).body.flashDeals).toBeNull();
  });

  it("leaves out a slide whose product is hidden, and can be seeded twice", async () => {
    await Product.updateOne({ slug: "nova-x12-pro" }, { status: "rejected" });
    expect((await get("/api/home")).body.slides).toHaveLength(2);
    await Product.updateOne({ slug: "nova-x12-pro" }, { status: "live" });

    await PopularSearch.updateOne({ locale: "en", q: "shoes" }, { count: 50 });
    await seedHome();
    await seedPopularSearches();
    expect((await get("/api/home")).body.slides).toHaveLength(3);
    expect(await HomeContent.countDocuments()).toBe(1);
    expect(await PopularSearch.countDocuments()).toBe(32);
    expect((await get("/api/search/history")).body.popular.slice(0, 2)).toEqual([
      "shoes",
      "nova x12",
    ]);
  });

  it("says nothing about shipping for a store without offers", async () => {
    await Offer.updateMany({}, { paused: true });
    const { body } = await get("/api/stores/techhaus");
    expect(body.trust).not.toHaveProperty("handlingDays");
    expect(body).toMatchObject({ productCount: 0, warrantyMonths: 0, categories: [], brands: [] });
  });
});
