import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { seedPlatformStore } from "../../seed/stores.js";
import { useTestDb } from "../../test/db.js";
import { GRADES, Offer } from "./offer.model.js";
import { Store } from "./store.model.js";

useTestDb();

const id = () => new Types.ObjectId();

describe("stores", () => {
  it("makes the slug from the name and numbers a repeated one", async () => {
    const slug = async (name: string) => (await Store.create({ name, owner: id() })).slug;
    expect(await slug("Karimi Tech")).toBe("karimi-tech");
    expect(await slug("Karimi  tech!")).toBe("karimi-tech-2");
    expect(await slug("فروشگاه سارا")).toBe("فروشگاه-سارا");
    expect(await slug("!!!")).toBe("store");
  });

  it("keeps the slug when the store is renamed", async () => {
    const store = await Store.create({ name: "Old name", owner: id() });
    store.name = "New name";
    await store.save();
    expect(store.slug).toBe("old-name");
  });

  it("allows one store per account and needs an owner", async () => {
    const owner = id();
    await Store.create({ name: "First", owner });
    await expect(Store.create({ name: "Second", owner })).rejects.toMatchObject({ code: 11000 });
    await expect(Store.create({ name: "Nobody" })).rejects.toThrow("owner");
  });

  it("seeds one Dukan store without an owner", async () => {
    await seedPlatformStore();
    await seedPlatformStore();
    const stores = await Store.find({ isPlatform: true });
    expect(stores.map((s) => [s.slug, s.owner])).toEqual([["dukan", undefined]]);
  });
});

describe("offers", () => {
  const check = (fields: object) =>
    new Offer({
      store: id(),
      variant: id(),
      condition: "new",
      priceCents: 89900,
      stock: 4,
      handlingDays: 1,
      ...fields,
    }).validate();

  it("accepts a new offer, and a used one in each grade", async () => {
    await check({ compareAtCents: 99900, warrantyMonths: 12 });
    for (const grade of GRADES) {
      await check({ condition: "used", grade, photos: ["a.jpg"], note: { en: "Light marks" } });
    }
  });

  it("refuses a used offer without a known grade", async () => {
    await expect(check({ condition: "used" })).rejects.toThrow("needs a grade");
    await expect(check({ condition: "used", grade: "broken" })).rejects.toThrow("grade");
  });

  it("refuses used details on a new offer", async () => {
    await expect(check({ grade: "good" })).rejects.toThrow("Only a used offer");
    await expect(check({ photos: ["a.jpg"] })).rejects.toThrow("Only a used offer");
  });

  it("refuses prices in part cents and a compare-at price that is not higher", async () => {
    await expect(check({ priceCents: 899.5 })).rejects.toThrow("whole number");
    await expect(check({ compareAtCents: 89900 })).rejects.toThrow("above the price");
  });
});
