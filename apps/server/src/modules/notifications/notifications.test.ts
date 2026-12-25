import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { sendMail, type Mail } from "../../lib/mailer.js";
import { pusher } from "../../lib/pusher.js";
import { useTestDb } from "../../test/db.js";
import { LOCALES, User } from "../users/user.model.js";
import { Order, Package, type PackageStatus } from "../orders/order.model.js";
import { creditDeposit } from "../wallets/deposits.js";
import { Wallet } from "../wallets/wallet.model.js";
import { deviceName, noticeCopy, noticeMail } from "./notice-email.js";
import { Notification } from "./notification.model.js";
import { noticesSettled, notify, packageData } from "./notify.js";

vi.mock("../../lib/mailer.js", () => ({ sendMail: vi.fn() }));
const mailed = vi.mocked(sendMail);
const pushed = vi.mocked(pusher!.trigger);

useTestDb({ replSet: true });
const app = createApp();

let cookie = "";
let me: Types.ObjectId;

beforeAll(async () => {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara Karimi", email: "sara@example.com", password: "correct horse battery" });
  cookie = (res.headers["set-cookie"] as unknown as string[])
    .map((c) => c.split(";")[0])
    .join("; ");
  me = new Types.ObjectId(res.body.user.id as string);
});
beforeEach(async () => {
  mailed.mockClear();
  await Notification.deleteMany({});
  await User.updateOne({ _id: me }, { $unset: { notificationPrefs: 1 } });
});

const get = (path: string) => request(app).get(path).set("Cookie", cookie);
const subjects = () => mailed.mock.calls.map(([m]) => (m as Mail).subject);

describe("preferences", () => {
  it("start as on A v2 · Notifications: all on but Promotions; email for Orders and Requests", async () => {
    const res = await get("/api/notifications/preferences");
    expect(res.body).toEqual({
      inApp: {
        orders: true,
        payments: true,
        requests: true,
        reviews: true,
        price_drops: true,
        promotions: false,
      },
      email: { orders: true, requests: true },
    });
  });

  it("turn categories on and off, and keep the others", async () => {
    const res = await request(app)
      .patch("/api/notifications/preferences")
      .set("Cookie", cookie)
      .send({ inApp: { payments: false, promotions: true }, email: { orders: false } });
    expect(res.status).toBe(200);
    expect(res.body.inApp).toMatchObject({ payments: false, promotions: true, orders: true });
    expect(res.body.email).toEqual({ orders: false, requests: true });
    expect((await get("/api/notifications/preferences")).body).toEqual(res.body);
  });

  it("have no Security switch: turning it off is refused", async () => {
    for (const body of [{ inApp: { security: false } }, { email: { security: false } }]) {
      const res = await request(app)
        .patch("/api/notifications/preferences")
        .set("Cookie", cookie)
        .send(body);
      expect(res.status).toBe(400);
    }
  });

  it("need sign-in", async () => {
    expect((await request(app).get("/api/notifications/preferences")).status).toBe(401);
  });
});

describe("notify", () => {
  it("skips the app notice for a switched-off category, and emails only Orders, Requests and Security", async () => {
    await User.updateOne({ _id: me }, { "notificationPrefs.inApp.payments": false });
    await notify(me, "deposit_added", { amountCents: 500 });
    expect(await Notification.countDocuments()).toBe(0);
    expect(mailed).not.toHaveBeenCalled(); // Payments has no email copy
  });

  it("always sends Security, in the app and by email, whatever the switches", async () => {
    await User.updateOne(
      { _id: me },
      {
        notificationPrefs: { inApp: { orders: false }, email: { orders: false, requests: false } },
      },
    );
    await notify(me, "password_changed", {});
    expect(await Notification.countDocuments({ kind: "password_changed" })).toBe(1);
    expect(subjects()).toEqual(["Your Dukan password was changed"]);
  });

  it("emails an Orders notice only while Orders email is on", async () => {
    const data = { order: "SA-1", package: 2, store: "SecondLife", refundCents: 15400 };
    await notify(me, "package_cancelled", data);
    expect(subjects()).toEqual(["Package 2 of SA-1 is cancelled"]);
    await User.updateOne({ _id: me }, { "notificationPrefs.email.orders": false });
    await notify(me, "package_cancelled", data);
    expect(mailed).toHaveBeenCalledOnce();
    expect(await Notification.countDocuments()).toBe(2); // the app notices still come
  });

  it("pushes each new app notice to the user's own channel, and only a refresh for a switched-off one", async () => {
    pushed.mockClear();
    await notify(me, "password_changed", {});
    const notice = await Notification.findOne().orFail();
    expect(pushed).toHaveBeenCalledExactlyOnceWith(
      `private-user-${String(me)}`,
      "notification",
      expect.objectContaining({ id: String(notice._id), kind: "password_changed", read: false }),
    );
    await User.updateOne({ _id: me }, { "notificationPrefs.inApp.payments": false });
    await notify(me, "deposit_added", { amountCents: 500 });
    expect(pushed).toHaveBeenCalledTimes(2);
    expect(pushed).toHaveBeenLastCalledWith(`private-user-${String(me)}`, "changed", {
      kind: "deposit_added",
      category: "payments",
    });
    expect(await Notification.countDocuments({ kind: "deposit_added" })).toBe(0);
  });

  it("never throws", async () => {
    mailed.mockRejectedValueOnce(new Error("smtp down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notify(me, "password_changed", {})).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("GET /api/notifications", () => {
  it("lists newest first with the unread count, filters, pages, and marks read", async () => {
    await notify(me, "deposit_added", { amountCents: 500 });
    await notify(me, "new_sign_in", { device: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" });
    await notify(me, "package_cancelled", {
      order: "SA-1",
      package: 1,
      store: "TechHaus",
      refundCents: 1,
    });

    const all = await get("/api/notifications");
    expect(all.body.unreadCount).toBe(3);
    expect(all.body.notifications.map((n: { kind: string }) => n.kind)).toEqual([
      "package_cancelled",
      "new_sign_in",
      "deposit_added",
    ]);
    expect(all.body.notifications[0]).toMatchObject({
      category: "orders",
      link: "/account/orders/SA-1",
      read: false,
      data: { order: "SA-1", package: 1, store: "TechHaus" },
    });

    const security = await get("/api/notifications?category=security");
    expect(security.body.notifications).toHaveLength(1);

    const page = await get("/api/notifications?limit=2");
    expect(page.body.hasMore).toBe(true);
    const next = await get(`/api/notifications?limit=2&before=${page.body.notifications[1].id}`);
    expect(next.body.notifications.map((n: { kind: string }) => n.kind)).toEqual(["deposit_added"]);
    expect(next.body.hasMore).toBe(false);

    const one = all.body.notifications[0].id as string;
    const read = await request(app).post(`/api/notifications/${one}/read`).set("Cookie", cookie);
    expect(read.status).toBe(204);
    const unread = await get("/api/notifications?unread=true");
    expect(unread.body.unreadCount).toBe(2);
    expect(unread.body.notifications).toHaveLength(2);

    await request(app).post("/api/notifications/read-all").set("Cookie", cookie).expect(204);
    expect((await get("/api/notifications")).body.unreadCount).toBe(0);
  });

  it("hides other users' notifications", async () => {
    const other = await Notification.create({
      user: new Types.ObjectId(),
      category: "security",
      kind: "password_changed",
      link: "/account/profile",
    });
    expect((await get("/api/notifications")).body.notifications).toHaveLength(0);
    const res = await request(app)
      .post(`/api/notifications/${other._id}/read`)
      .set("Cookie", cookie);
    expect(res.status).toBe(404);
  });

  it("refuses a bad filter", async () => {
    expect((await get("/api/notifications?category=spam")).status).toBe(400);
  });
});

describe("events raise notifications", () => {
  it("a password sign-in raises new_sign_in with the device", async () => {
    await request(app)
      .post("/api/auth/signin")
      .set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/605.1")
      .send({ email: "sara@example.com", password: "correct horse battery" })
      .expect(200);
    await noticesSettled(); // raised after the answer, so the email does not hold up sign-in
    const n = await Notification.findOne({ kind: "new_sign_in" });
    expect(n?.category).toBe("security");
    expect(String(n?.data.device)).toContain("iPhone");
    expect(mailed.mock.lastCall?.[0].text).toContain("Safari on iPhone");
  });

  it("a wallet deposit raises deposit_added once, even when Stripe resends it", async () => {
    const intent = { id: "pi_dep", amount_received: 5000, metadata: { userId: String(me) } };
    await creditDeposit(intent as never);
    await creditDeposit(intent as never);
    const found = await Notification.find({ kind: "deposit_added" });
    expect(found).toHaveLength(1);
    expect(found[0]!.data).toEqual({ amountCents: 5000 });
  });

  it("a new password from the profile raises password_changed", async () => {
    const res = await request(app)
      .patch("/api/me")
      .set("Cookie", cookie)
      .send({ currentPassword: "correct horse battery", password: "a brand new passphrase" });
    expect(res.status).toBe(200);
    cookie = (res.headers["set-cookie"] as unknown as string[])
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(await Notification.countDocuments({ kind: "password_changed" })).toBe(1);
  });
});

/** An order with two packages, the first sent, as E-Shipped shows it. */
async function shippedOrder() {
  const order = await Order.create({
    number: "SA-10482",
    user: me,
    itemsTotalCents: 104300,
    shippingCents: 0,
    totalCents: 104300,
    walletCents: 0,
    cardCents: 104300,
  });
  const at = (d: string) => new Date(`2026-12-${d}T10:00:00Z`);
  const pkg = (
    name: string,
    title: string,
    cents: number,
    status: PackageStatus,
    history: { status: PackageStatus; at: Date }[],
  ) => ({
    order: order._id,
    user: me,
    store: new Types.ObjectId(),
    storeSnapshot: { name, slug: name.toLowerCase(), isPlatform: false },
    items: [{ offer: new Types.ObjectId(), title, priceCents: cents, quantity: 1 }],
    itemsTotalCents: cents,
    shippingCents: 0,
    discountShareCents: 0,
    commissionPercent: 5,
    commissionCents: 0,
    status,
    history,
  });
  const [sent] = await Package.create([
    pkg("TechHaus", "iPhone 16 Pro", 89900, "sending", [
      { status: "paid", at: at("12") },
      { status: "checking", at: at("13") },
      { status: "sending", at: at("14") },
    ]),
    pkg("SecondLife", "Marshall Monitor III A.N.C.", 15400, "checking", [
      { status: "paid", at: at("12") },
    ]),
  ]);
  return sent!;
}

describe("emails (6.4)", () => {
  beforeEach(async () => {
    await Promise.all([Order.deleteMany({}), Package.deleteMany({}), Wallet.deleteMany({})]);
  });
  const sara = { _id: new Types.ObjectId(), name: "Sara Karimi", email: "sara@example.com" };

  it("E-Shipped: the steps, the item and the other packages", async () => {
    const sent = await shippedOrder();
    const data = await packageData(sent._id);
    expect(data).toMatchObject({ order: "SA-10482", package: 1, store: "TechHaus" });
    const mail = (await noticeMail("package_sent", { ...sara, _id: me, locale: "en" }, data))!;
    expect(mail.subject).toBe("TechHaus sent package 1 of SA-10482");
    expect(mail.html).toContain("Package 1 is on the way");
    expect(mail.html).toContain("Package 1 of 2 · sold by TechHaus");
    expect(mail.html).toContain("Your other 1 packages, from SecondLife");
    expect(mail.html).toContain("/account/orders/SA-10482");
  });

  it("E-Return: the refund and the wallet balance after it, with the reason", async () => {
    const sent = await shippedOrder();
    await Package.updateOne(
      { _id: sent._id },
      { returnRequest: { reason: "not_as_described", photos: [], at: new Date() } },
    );
    await Wallet.create({ kind: "user", owner: me, availableCents: 37750 });
    const data = { ...(await packageData(sent._id)), refundCents: 12900 };
    const mail = (await noticeMail("return_refunded", { ...sara, _id: me, locale: "en" }, data))!;
    expect(mail.subject).toBe("Your return is approved: $129.00 is in your wallet");
    expect(mail.html).toContain("reason: not as described");
    expect(mail.html).toContain("$377.50");
    expect(mail.html).toContain("/account/wallet");
  });

  it("seller approved: in every language with the store's name; Checking and Delivered send none", async () => {
    for (const locale of LOCALES) {
      const mail = (await noticeMail(
        "seller_approved",
        { ...sara, locale },
        { store: "<i>K</i>" },
      ))!;
      expect(mail.subject).not.toMatch(/\{\w+\}/);
      expect(mail.html).not.toContain("<i>K</i>");
      expect(mail.html).toContain("/seller/dashboard");
    }
    const en = (await noticeMail(
      "seller_approved",
      { ...sara, locale: "en" },
      { store: "Hassan Mobile" },
    ))!;
    expect(en.subject).toBe("Your store Hassan Mobile is open on Dukan");
    for (const kind of ["package_checking", "package_delivered", "return_approved"] as const) {
      expect(await noticeMail(kind, { ...sara, locale: "en" }, {})).toBeUndefined();
    }
  });

  it("is in every language, right to left with native digits, and escapes what users type", async () => {
    for (const locale of LOCALES) {
      const data = { order: "SA-7", package: 3, store: "<b>Shop</b>", refundCents: 4399 };
      const mail = (await noticeMail("package_cancelled", { ...sara, locale }, data))!;
      expect(mail.html).toContain(`lang="${locale}"`);
      expect(mail.html).not.toContain("<b>Shop</b>");
      expect(mail.subject).not.toMatch(/\{\w+\}/);
      if (locale !== "en") expect(mail.html).toContain('dir="rtl"');
    }
    const fa = (await noticeMail(
      "package_cancelled",
      { ...sara, locale: "fa" },
      { order: "SA-7", package: 3, store: "x", refundCents: 4399 },
    ))!;
    expect(fa.subject).toContain("۳");
  });

  it("has every string in every language, and names devices", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" ? keys(v).map((s) => `${k}.${s}`) : [k],
      );
    for (const locale of LOCALES) expect(keys(noticeCopy[locale])).toEqual(keys(noticeCopy.en));
    expect(
      deviceName("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/130 Safari/537", "en"),
    ).toBe("Chrome on Windows");
    expect(deviceName("curl/8", "en")).toBe("a new device");
  });

  it("sends nothing to an account without an email, and has no copy for Payments", async () => {
    expect(
      await noticeMail("password_changed", { ...sara, email: undefined, locale: "en" }, {}),
    ).toBeUndefined();
    expect(
      await noticeMail("deposit_added", { ...sara, locale: "en" }, { amountCents: 1 }),
    ).toBeUndefined();
  });
});
