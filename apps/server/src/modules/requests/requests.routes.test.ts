import { put } from "@vercel/blob";
import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { advance, restartWaiting } from "../../jobs/advance.js";
import { qstash } from "../../lib/qstash.js";
import { useTestDb } from "../../test/db.js";
import { Category } from "../catalog/category.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Settings } from "../settings/settings.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { AdminRequest } from "./admin-request.model.js";
import { SellerRequest } from "./seller-request.model.js";

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (path: string) => ({
    url: `https://store.public.blob.vercel-storage.com/${path}`,
  })),
}));
const stored = vi.mocked(put);
const published = vi.mocked(qstash!.publishJSON);

useTestDb({ replSet: true });
const app = createApp();
const PATH = "/api/requests/seller";

const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(32)]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const pdf = Buffer.from("%PDF-1.7 not an image");

let n = 0;
let cookie = "";
let userId = "";
let categories: string[] = [];

async function signUp() {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({
      name: "Ali Hassan",
      email: `ali${++n}@example.com`,
      password: "correct horse battery",
    });
  userId = res.body.user.id;
  return (res.headers["set-cookie"] as unknown as string[]).map((c) => c.split(";")[0]).join("; ");
}

type Fields = Record<string, string | string[]>;
const FIELDS: Fields = {
  name: "Hassan Mobile",
  description: "New and used phones from Baghdad. Every phone is tested.",
  condition: "both",
  startingSize: "1-20",
  email: "ali.h@example.com",
  phone: "+964 770 555 0142",
  country: "IQ",
  city: "Baghdad",
  idType: "national_id",
  idNumber: "A12345678",
  holder: "Ali Hassan",
  bank: "rafidain",
  iban: "IQ98 NBIQ 8501 2345 6789 012",
  agree: "true",
};
type Files = Partial<Record<"logo" | "idFront" | "idBack", Buffer | null>>;

/** Sends the form; `fields` and `files` replace the defaults, null leaves a file out. */
function send(fields: Fields = {}, files: Files = {}, as = cookie) {
  const req = request(app).post(PATH).set("Cookie", as);
  const all: Fields = { categories, ...FIELDS, ...fields };
  for (const [key, value] of Object.entries(all)) {
    for (const v of Array.isArray(value) ? value : [value]) req.field(key, v);
  }
  const chosen: Files = { logo: png, idFront: jpeg, idBack: png, ...files };
  for (const [key, data] of Object.entries(chosen)) {
    if (data) req.attach(key, data, `${key}.bin`);
  }
  return req;
}

beforeEach(async () => {
  stored.mockClear();
  published.mockClear();
  await Promise.all(
    [SellerRequest, AdminRequest, Store, Category, User, Notification].map((m) =>
      (m as typeof Store).deleteMany({}),
    ),
  );
  await Settings.updateOne(
    { _id: "settings" },
    { autoProcessing: true, autoProcessingSeconds: 10 },
    { upsert: true },
  );
  const made = await Category.insertMany(
    ["Phones", "Audio", "Laptops", "Wearables"].map((name) => ({
      name: { en: name },
      slug: name.toLowerCase(),
      productType: new Types.ObjectId(),
    })),
  );
  categories = made.slice(0, 2).map((c) => c.slug);
  cookie = await signUp();
});

describe("POST /api/requests/seller", () => {
  it("takes the request, keeps the logo, keeps no identity file and schedules the approval", async () => {
    const res = await send({ slug: "my-own-link" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: "pending",
      name: "Hassan Mobile",
      categories,
      city: "Baghdad",
    });
    // Only the logo is stored; the ID photos never reach storage.
    expect(stored).toHaveBeenCalledOnce();
    expect(stored.mock.lastCall![0]).toBe(`stores/${userId}/image.png`);
    const saved = (await SellerRequest.findById(res.body.id).lean())!;
    expect(saved.identity).toEqual({ type: "national_id", numberLast4: "5678", provided: true });
    expect(JSON.stringify(saved)).not.toContain("A12345678");
    expect(saved.payout).toEqual({
      holder: "Ali Hassan",
      bank: "rafidain",
      iban: "IQ98NBIQ850123456789012",
    });
    // There is no store link field.
    expect(saved).not.toHaveProperty("slug");
    expect(published).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { kind: "seller_request", id: res.body.id, from: "pending", to: "approved" },
        deduplicationId: `seller_request-${res.body.id}-approved`,
      }),
    );
  });

  it("is approved by auto-processing: the store opens with a link from its name and the Seller role", async () => {
    const { body } = await send();
    expect(
      await advance({ kind: "seller_request", id: body.id, from: "pending", to: "approved" }),
    ).toBe("moved");
    const store = (await Store.findOne({ owner: userId }))!;
    expect(store).toMatchObject({ name: "Hassan Mobile", slug: "hassan-mobile", city: "Baghdad" });
    expect(store.logo).toMatch(/stores\//);
    expect(store.description?.en).toBe(FIELDS.description);
    expect((await User.findById(userId))!.roles).toEqual(["user", "seller"]);
    expect((await Notification.findOne({ kind: "seller_approved" }))!.data).toEqual({
      store: "Hassan Mobile",
    });
    const latest = await request(app).get(PATH).set("Cookie", cookie);
    expect(latest.body.request.status).toBe("approved");
    expect(latest.body.request.history.map((h: { status: string }) => h.status)).toEqual([
      "pending",
      "approved",
    ]);
    // Now that the account has a store, another request is refused.
    expect((await send()).body.error.code).toBe("has_store");
  });

  it("allows one open request at a time", async () => {
    expect((await send()).status).toBe(201);
    const again = await send();
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("request_open");
  });

  it("is open to a Super-admin without a store, and refused to an account with one", async () => {
    await User.updateOne({ _id: userId }, { roles: ["user", "superadmin"] });
    expect((await send()).status).toBe(201);
    const seller = await signUp();
    await Store.create({ name: "Karimi Tech", owner: userId });
    const res = await send({}, {}, seller);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("has_store");
  });

  it("after a rejection keeps the reason and accepts a new request", async () => {
    const { body } = await send();
    await SellerRequest.updateOne(
      { _id: body.id },
      { status: "rejected", rejectReason: "The ID photo is blurry" },
    );
    const latest = await request(app).get(PATH).set("Cookie", cookie);
    expect(latest.body.request).toMatchObject({
      status: "rejected",
      rejectReason: "The ID photo is blurry",
    });
    expect((await send()).status).toBe(201);
    expect(await SellerRequest.countDocuments({ user: userId })).toBe(2);
  });

  it("checks every field and names each problem", async () => {
    const res = await send({
      name: "Hi",
      description: "Too short",
      categories: [],
      condition: "refurbished",
      startingSize: "1000",
      email: "nope",
      phone: "12345",
      country: "FR",
      city: "",
      idType: "licence",
      idNumber: "12",
      holder: "",
      bank: "my-bank",
      iban: "DE89370400440532013000",
      agree: "false",
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(
      [
        "agree",
        "bank",
        "categories",
        "city",
        "condition",
        "country",
        "description",
        "email",
        "holder",
        "iban",
        "idNumber",
        "idType",
        "name",
        "phone",
        "startingSize",
      ].sort(),
    );
    expect(await SellerRequest.countDocuments()).toBe(0);
  });

  it("takes up to 3 known categories", async () => {
    const all = await Category.find().distinct("_id");
    const four = await send({ categories: all.map(String) });
    expect(four.body.error.fields.categories).toBe("Pick up to 3 categories");
    const unknown = await send({ categories: ["not-a-category"] });
    expect(unknown.body.error.fields.categories).toBe("Pick categories from the list");
  });

  it("needs the logo and both sides, as JPEG or PNG under 5 MB, and stores nothing otherwise", async () => {
    const missing = await send({}, { logo: null, idBack: null });
    expect(Object.keys(missing.body.error.fields).sort()).toEqual(["idBack", "logo"]);
    const wrong = await send({}, { idFront: pdf });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.fields).toEqual({ idFront: "Use a JPEG or PNG image" });
    const big = Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024)]);
    expect((await send({}, { idBack: big })).body.error.fields.idBack).toBe(
      "Use a file under 5 MB",
    );
    expect(stored).not.toHaveBeenCalled();
    expect(await SellerRequest.countDocuments()).toBe(0);
  });

  it("refuses a body that is not a form, and a visitor", async () => {
    const json = await request(app).post(PATH).set("Cookie", cookie).send({ name: "x" });
    expect(json.status).toBe(415);
    expect((await send({}, {}, "")).status).toBe(401);
  });
});

describe("GET /api/requests/seller", () => {
  it("is null before any request", async () => {
    const res = await request(app).get(PATH).set("Cookie", cookie);
    expect(res.body).toEqual({ request: null });
  });
});

describe("/api/requests/admin", () => {
  const ADMIN = "/api/requests/admin";
  const REASON = "I help run the store's catalog and want to review new products.";
  const ask = (reason = REASON, as = cookie) =>
    request(app).post(ADMIN).set("Cookie", as).send({ reason });
  const step = (id: string) =>
    advance({ kind: "admin_request", id, from: "pending", to: "approved" });

  it("is approved after one step: the Super-admin role and a notice", async () => {
    expect((await request(app).get(ADMIN).set("Cookie", cookie)).body).toEqual({ request: null });
    const res = await ask();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "pending", reason: REASON });
    expect(published).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { kind: "admin_request", id: res.body.id, from: "pending", to: "approved" },
        delay: 10,
        deduplicationId: `admin_request-${res.body.id}-approved`,
      }),
    );
    expect(await step(res.body.id)).toBe("moved");
    expect((await User.findById(userId))!.roles).toEqual(["user", "superadmin"]);
    const notice = (await Notification.findOne({ kind: "admin_approved" }))!;
    expect(notice).toMatchObject({ category: "requests", link: "/admin" });
    const latest = await request(app).get(ADMIN).set("Cookie", cookie);
    expect(latest.body.request.history.map((h: { status: string }) => h.status)).toEqual([
      "pending",
      "approved",
    ]);
    // A repeated message changes nothing; now a Super-admin, another request is refused.
    expect(await step(res.body.id)).toBe("repeat");
    const again = await ask();
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("already_admin");
  });

  it("waits while auto-processing is off, and is picked up when it is back on", async () => {
    await Settings.updateOne({ _id: "settings" }, { autoProcessing: false });
    const { body } = await ask();
    expect(published).not.toHaveBeenCalled();
    expect(await step(body.id)).toBe("off");
    expect((await AdminRequest.findById(body.id))!.status).toBe("pending");
    expect((await User.findById(userId))!.roles).toEqual(["user"]);
    await Settings.updateOne({ _id: "settings" }, { autoProcessing: true });
    expect(await restartWaiting()).toBe(1);
    expect(published.mock.lastCall![0].body).toMatchObject({ kind: "admin_request", id: body.id });
  });

  it("refuses a second open request, a Super-admin, a bad reason and a visitor", async () => {
    expect((await ask()).status).toBe(201);
    const open = await ask();
    expect(open.status).toBe(409);
    expect(open.body.error.code).toBe("request_open");

    const other = await signUp();
    await User.updateOne({ _id: userId }, { roles: ["user", "superadmin"] });
    expect((await ask(REASON, other)).body.error.code).toBe("already_admin");

    const third = await signUp();
    const short = await ask("Too short", third);
    expect(short.status).toBe(400);
    expect(short.body.error.fields.reason).toBe("20 to 300 characters");
    expect((await ask("x".repeat(301), third)).status).toBe(400);
    expect((await ask(REASON, "")).status).toBe(401);
    expect(await AdminRequest.countDocuments()).toBe(1);
  });

  it("after a rejection keeps the reason and accepts a new request", async () => {
    const { body } = await ask();
    await AdminRequest.updateOne({ _id: body.id }, { status: "rejected", rejectReason: "Not now" });
    const latest = await request(app).get(ADMIN).set("Cookie", cookie);
    expect(latest.body.request).toMatchObject({ status: "rejected", rejectReason: "Not now" });
    expect((await ask()).status).toBe(201);
  });
});
