import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Address } from "./address.model.js";
import { GeocodeCache } from "./geocode.routes.js";

useTestDb();
const app = createApp();

async function signUp(email: string) {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email, password: "correct horse battery" });
  return (res.headers["set-cookie"] as unknown as string[]).map((c) => c.split(";")[0]).join("; ");
}

let sara = "";
let ali = "";
beforeAll(async () => {
  sara = await signUp("sara@example.com");
  ali = await signUp("ali@example.com");
});

const home = {
  label: "home",
  fullName: "Sara Karimi",
  phone: "+964 750 123 4567",
  street: "60 Meter Street",
  building: "Building 12, Floor 3",
  city: "Erbil",
  country: "Iraq",
  lat: 36.19,
  lng: 44.01,
};
const work = { ...home, label: "work", street: "Empire Business Towers", building: "Tower B" };

const add = (body: object, cookie = sara) =>
  request(app).post("/api/addresses").set("Cookie", cookie).send(body);
const ids = (res: request.Response) =>
  res.body.addresses.map((a: { id: string; isDefault: boolean }) => [a.id, a.isDefault]);

describe("/api/addresses", () => {
  beforeEach(async () => {
    await Address.deleteMany({});
  });

  it("is 401 without sign-in", async () => {
    expect((await request(app).get("/api/addresses")).status).toBe(401);
  });

  it("adds an address; the first becomes the default", async () => {
    const res = await add(home);
    expect(res.status).toBe(201);
    expect(res.body.addresses).toEqual([{ id: expect.any(String), ...home, isDefault: true }]);
    const two = await add(work);
    expect(two.body.addresses.map((a: { label: string }) => a.label)).toEqual(["home", "work"]);
    expect(two.body.addresses[1].isDefault).toBe(false);
  });

  it("refuses a bad address with field errors", async () => {
    const res = await add({ ...home, phone: "call me", lat: 200, city: "" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(["city", "lat", "phone"]);
  });

  it("keeps one default when a new one asks for it", async () => {
    await add(home);
    const res = await add({ ...work, isDefault: true });
    const [first, second] = res.body.addresses;
    expect(first).toMatchObject({ label: "work", isDefault: true });
    expect(second).toMatchObject({ label: "home", isDefault: false });
  });

  it("edits an address and moves the default", async () => {
    await add(home);
    const id = (await add(work)).body.addresses[1].id;
    const res = await request(app)
      .patch(`/api/addresses/${id}`)
      .set("Cookie", sara)
      .send({ street: "Gulan Street", isDefault: true });
    expect(res.status).toBe(200);
    expect(res.body.addresses[0]).toMatchObject({ id, street: "Gulan Street", isDefault: true });
    expect(res.body.addresses[1].isDefault).toBe(false);
    const empty = await request(app).patch(`/api/addresses/${id}`).set("Cookie", sara).send({});
    expect(empty.status).toBe(400);
  });

  it("sets the default", async () => {
    const first = (await add(home)).body.addresses[0].id;
    const second = (await add(work)).body.addresses[1].id;
    const res = await request(app).post(`/api/addresses/${second}/default`).set("Cookie", sara);
    expect(ids(res)).toEqual([
      [second, true],
      [first, false],
    ]);
  });

  it("deletes; deleting the default hands it to the newest other address", async () => {
    const first = (await add(home)).body.addresses[0].id;
    await add(work);
    const third = (await add({ ...home, label: "other" })).body.addresses[2].id;
    const res = await request(app).delete(`/api/addresses/${first}`).set("Cookie", sara);
    expect(res.status).toBe(200);
    expect(res.body.addresses).toHaveLength(2);
    expect(res.body.addresses[0]).toMatchObject({ id: third, isDefault: true });
  });

  it("keeps each buyer's addresses to themselves", async () => {
    const id = (await add(home)).body.addresses[0].id;
    expect((await request(app).get("/api/addresses").set("Cookie", ali)).body.addresses).toEqual(
      [],
    );
    for (const res of [
      await request(app).patch(`/api/addresses/${id}`).set("Cookie", ali).send({ city: "Duhok" }),
      await request(app).post(`/api/addresses/${id}/default`).set("Cookie", ali),
      await request(app).delete(`/api/addresses/${id}`).set("Cookie", ali),
    ]) {
      expect(res.status).toBe(404);
    }
    expect((await Address.findById(id))!.city).toBe("Erbil");
  });

  it("stops at 20 addresses", async () => {
    for (let i = 0; i < 20; i++) expect((await add(home)).status).toBe(201);
    const res = await add(home);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("too_many");
  });
});

describe("GET /api/geocode", () => {
  const erbil = {
    display_name: "60 Meter Street, Erbil, Iraq",
    lat: "36.19",
    lon: "44.01",
    address: { road: "60 Meter Street", city: "Erbil", country: "Iraq" },
  };
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await GeocodeCache.deleteMany({});
    await mongoose.connection.collection("geocodeslots").deleteMany({});
    fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response(JSON.stringify([erbil]), { status: 200 }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const search = (q: string) => request(app).get("/api/geocode").query({ q }).set("Cookie", sara);

  it("is 401 without sign-in and 400 for a short query", async () => {
    expect((await request(app).get("/api/geocode").query({ q: "erbil" })).status).toBe(401);
    expect((await search("er")).status).toBe(400);
  });

  it("passes the search to Nominatim and shapes the places", async () => {
    const res = await search("60 meter street erbil");
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      {
        label: erbil.display_name,
        lat: 36.19,
        lng: 44.01,
        street: "60 Meter Street",
        city: "Erbil",
        country: "Iraq",
      },
    ]);
    const [url, init] = fetchSpy.mock.calls[0] as [URL, RequestInit];
    expect(url.searchParams.get("q")).toBe("60 meter street erbil");
    expect(url.searchParams.get("accept-language")).toBe("en");
    expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(/^Dukan/);
  });

  it("sends at most one request a second, and answers repeats from the cache", async () => {
    expect((await search("erbil")).status).toBe(200);
    const busy = await search("duhok");
    expect(busy.status).toBe(429);
    expect(busy.headers["retry-after"]).toBe("1");
    // The same search, in other case and spacing, is cached: no new request.
    expect((await search("  ERBIL ")).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await new Promise((r) => setTimeout(r, 1000));
    expect((await search("duhok")).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("answers 502 when Nominatim fails, and caches nothing", async () => {
    fetchSpy.mockImplementation(async () => new Response("down", { status: 503 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await search("erbil")).status).toBe(502);
    expect(await GeocodeCache.countDocuments()).toBe(0);
  });
});
