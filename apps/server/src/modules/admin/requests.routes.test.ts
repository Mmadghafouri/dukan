import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { makePackage, offersOf } from "../../test/engagement.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Category } from "../catalog/category.model.js";
import { ProductType } from "../catalog/product-type.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Package } from "../orders/order.model.js";
import { requestReturn } from "../orders/return.js";
import { AdminRequest } from "../requests/admin-request.model.js";
import { CategoryRequest } from "../requests/category-request.model.js";
import { SellerRequest } from "../requests/seller-request.model.js";
import { Settings } from "../settings/settings.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { post } from "../wallets/ledger.js";
import { Wallet } from "../wallets/wallet.model.js";
import { requestWithdrawal, Withdrawal } from "../wallets/withdrawals.js";

useTestDb({ replSet: true });
const app = createApp();

let owner: Types.ObjectId;
let techhaus: { _id: Types.ObjectId; owner: Types.ObjectId };
let n = 0;
const as = (user: Types.ObjectId) => `${ACCESS_COOKIE}=${signAccessToken(String(user))}`;
const list = (query = "") =>
  request(app).get(`/api/admin/requests${query}`).set("Cookie", as(owner));
const act = (path: string, body: object = {}) =>
  request(app).post(`/api/admin/requests${path}`).set("Cookie", as(owner)).send(body);
const noticesOf = async (user: Types.ObjectId, kind: string) =>
  Notification.find({ user, kind }).lean();

async function newUser() {
  n++;
  return (await User.create({ name: `Person ${n}`, email: `person${n}@example.com` }))._id;
}

async function sellerRequest() {
  const user = await newUser();
  const category = await Category.findOne().orFail();
  return SellerRequest.create({
    user,
    name: `Store number ${n}`,
    logo: "https://example.com/logo.png",
    description: "Used phones and audio, all tested.",
    categories: [category._id],
    condition: "used",
    startingSize: "1-20",
    email: `store${n}@example.com`,
    phone: "+964 750 000 0000",
    country: "IQ",
    city: "Erbil",
    identity: { type: "passport", numberLast4: "1234", provided: true },
    payout: { holder: "Person", bank: "rafidain", iban: "IQ98NBIQ850123456789012" },
    history: [{ status: "pending", at: new Date() }],
  });
}

async function adminRequest() {
  return AdminRequest.create({
    user: await newUser(),
    reason: "I would like to help review new products.",
    history: [{ status: "pending", at: new Date() }],
  });
}

const categoryRequest = (name = "Smart rings") =>
  CategoryRequest.create({
    user: techhaus.owner,
    store: techhaus._id,
    name,
    note: "We have 6 smart rings to list.",
  });

async function returnRequest() {
  const buyer = await newUser();
  const pkg = await makePackage(
    String(buyer),
    "iphone-16-pro",
    await offersOf("iphone-16-pro", "techhaus"),
  );
  await requestReturn(String(pkg._id), buyer, { reason: "not_as_described", photos: [] });
  return { id: String(pkg._id), buyer };
}

const available = async () =>
  (await Wallet.findOne({ kind: "seller", owner: techhaus._id }).lean())?.availableCents ?? 0;

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
  const store = await Store.findOne({ slug: "techhaus" }).orFail();
  techhaus = { _id: store._id, owner: store.owner! };
  await post([
    {
      wallet: { kind: "seller", owner: techhaus._id },
      type: "adjustment",
      amountCents: 10_000,
      ref: { kind: "seed", id: "test" },
    },
  ]);
  await Settings.updateOne({ _id: "settings" }, { autoProcessing: false }, { upsert: true });
});

describe("GET /api/admin/requests", () => {
  it("lists every type, waiting for a person while auto-processing is off", async () => {
    await Promise.all([sellerRequest(), adminRequest(), categoryRequest("Drones")]);
    const res = await list();
    expect(res.status).toBe(200);
    const types = res.body.requests.map((r: { type: string }) => r.type);
    expect(types).toEqual(expect.arrayContaining(["seller", "admin", "category"]));
    expect(res.body.requests.every((r: { manual: boolean }) => r.manual)).toBe(true);
    expect(res.body.counts.all).toBe(res.body.total);
    const admins = await list("?type=admin");
    expect(admins.body.requests.every((r: { type: string }) => r.type === "admin")).toBe(true);
  });

  it("marks only new categories as waiting for a person while auto-processing is on", async () => {
    await Settings.updateOne({ _id: "settings" }, { autoProcessing: true });
    const res = await list();
    for (const r of res.body.requests) expect(r.manual).toBe(r.type === "category");
    await Settings.updateOne({ _id: "settings" }, { autoProcessing: false });
  });

  it("is for Super-admins only", async () => {
    const res = await request(app).get("/api/admin/requests").set("Cookie", as(techhaus.owner));
    expect(res.status).toBe(403);
  });
});

describe("seller requests", () => {
  it("approving opens the store", async () => {
    const r = await sellerRequest();
    const res = await act(`/seller/${r._id}/approve`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe("approved");
    expect((await User.findById(r.user).orFail()).roles).toContain("seller");
    expect(await Store.exists({ owner: r.user })).toBeTruthy();
    expect(await noticesOf(r.user, "seller_approved")).toHaveLength(1);
    expect((await act(`/seller/${r._id}/approve`)).status).toBe(409);
    const handled = await list("?view=handled&type=seller");
    expect(handled.body.requests.map((x: { id: string }) => x.id)).toContain(String(r._id));
  });

  it("rejecting keeps the reason and tells the person", async () => {
    const r = await sellerRequest();
    const res = await act(`/seller/${r._id}/reject`, { reason: "The ID photo is unreadable" });
    expect(res.status).toBe(200);
    expect(await SellerRequest.findById(r._id).lean()).toMatchObject({
      status: "rejected",
      rejectReason: "The ID photo is unreadable",
    });
    const [notice] = await noticesOf(r.user, "seller_rejected");
    expect(notice?.data).toMatchObject({ reason: "The ID photo is unreadable" });
    expect((await act(`/seller/${r._id}/reject`, { reason: "Again" })).status).toBe(409);
  });

  it("needs a reason to reject", async () => {
    const r = await sellerRequest();
    expect((await act(`/seller/${r._id}/reject`, { reason: "" })).status).toBe(400);
  });
});

describe("admin requests", () => {
  it("approving makes a Super-admin", async () => {
    const r = await adminRequest();
    expect((await act(`/admin/${r._id}/approve`)).status).toBe(200);
    expect((await User.findById(r.user).orFail()).roles).toContain("superadmin");
    expect(await noticesOf(r.user, "admin_approved")).toHaveLength(1);
  });

  it("rejecting tells the person why", async () => {
    const r = await adminRequest();
    expect((await act(`/admin/${r._id}/reject`, { reason: "We have enough admins" })).status).toBe(
      200,
    );
    expect((await User.findById(r.user).orFail()).roles).not.toContain("superadmin");
    expect(await noticesOf(r.user, "admin_rejected")).toHaveLength(1);
  });
});

describe("new category requests", () => {
  const names = { en: "Smart rings", fa: "حلقه هوشمند", ar: "خواتم ذكية", ckb: "ئەڵقەی زیرەک" };

  it("adding makes the category with four names", async () => {
    const r = await categoryRequest();
    const productType = (await ProductType.findOne().orFail())._id;
    const parent = (await Category.findOne({ slug: "wearables" }).orFail())._id;
    const res = await act(`/category/${r._id}/add`, { name: names, parent, productType });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const category = await Category.findById(res.body.id).orFail();
    expect(category.name).toMatchObject(names);
    expect(category.parent?.equals(parent)).toBe(true);
    expect(await CategoryRequest.findById(r._id).lean()).toMatchObject({
      status: "added",
      category: category._id,
    });
    const [notice] = await noticesOf(techhaus.owner, "category_added");
    expect(notice?.data).toMatchObject({ name: "Smart rings" });
    expect((await act(`/category/${r._id}/add`, { name: names, productType })).status).toBe(409);
  });

  it("needs a name in every language", async () => {
    const r = await categoryRequest("Drones 2");
    const productType = (await ProductType.findOne().orFail())._id;
    const res = await act(`/category/${r._id}/add`, { name: { en: "Drones" }, productType });
    expect(res.status).toBe(400);
    expect(res.body.error.fields["name.fa"]).toBeDefined();
  });

  it("rejecting tells the seller", async () => {
    const r = await categoryRequest("Socks");
    expect((await act(`/category/${r._id}/reject`, { reason: "Fits Clothing" })).status).toBe(200);
    expect(await CategoryRequest.findById(r._id).lean()).toMatchObject({ status: "rejected" });
    expect(await noticesOf(techhaus.owner, "category_rejected")).toHaveLength(1);
  });

  it("is never approved by the generic approve route", async () => {
    const r = await categoryRequest("Kites");
    expect((await act(`/category/${r._id}/approve`)).status).toBe(400);
  });
});

describe("return requests", () => {
  it("approving refunds the buyer at once", async () => {
    const r = await returnRequest();
    const res = await act(`/return/${r.id}/approve`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe("refunded");
    expect(await Package.findById(r.id).lean()).toMatchObject({
      status: "returned",
      returnRequest: { status: "refunded" },
    });
    expect(await noticesOf(r.buyer, "return_refunded")).toHaveLength(1);
  });

  it("rejecting leaves the package delivered", async () => {
    const r = await returnRequest();
    expect((await act(`/return/${r.id}/reject`, { reason: "Used for months" })).status).toBe(200);
    expect(await Package.findById(r.id).lean()).toMatchObject({
      status: "delivered",
      returnRequest: { status: "rejected", rejectReason: "Used for months" },
    });
    const [notice] = await noticesOf(r.buyer, "return_rejected");
    expect(notice?.data).toMatchObject({ reason: "Used for months" });
  });

  it("names the order in the list", async () => {
    const r = await returnRequest();
    const res = await list("?type=return");
    const row = res.body.requests.find((x: { id: string }) => x.id === r.id);
    expect(row.order).toMatch(/^SA-\d+$/);
  });
});

describe("withdrawal requests", () => {
  it("approving pays out", async () => {
    const w = await requestWithdrawal(techhaus._id, 2500);
    expect((await act(`/withdrawal/${w._id}/approve`)).status).toBe(200);
    expect((await Withdrawal.findById(w._id).lean())?.status).toBe("paid_out");
    expect(await noticesOf(techhaus.owner, "withdrawal_paid")).toHaveLength(1);
  });

  it("rejecting puts the money back in the available balance", async () => {
    const before = await available();
    const w = await requestWithdrawal(techhaus._id, 3000);
    expect(await available()).toBe(before - 3000);
    expect(
      (await act(`/withdrawal/${w._id}/reject`, { reason: "Bank details wrong" })).status,
    ).toBe(200);
    expect(await available()).toBe(before);
    expect((await Withdrawal.findById(w._id).lean())?.status).toBe("rejected");
    const [notice] = await noticesOf(techhaus.owner, "withdrawal_rejected");
    expect(notice?.data).toMatchObject({ amountCents: 3000, reason: "Bank details wrong" });
  });
});

it("answers 404 for an unknown request", async () => {
  expect((await act("/seller/0123456789abcdef01234567/approve")).status).toBe(404);
  expect((await act("/admin/0123456789abcdef01234567/reject", { reason: "Nope" })).status).toBe(
    404,
  );
});
