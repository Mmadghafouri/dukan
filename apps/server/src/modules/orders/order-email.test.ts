import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendMail } from "../../lib/mailer.js";
import { stripe } from "../../lib/stripe.js";
import { useTestDb } from "../../test/db.js";
import { User } from "../users/user.model.js";
import { Order, Package } from "./order.model.js";
import { notify } from "../notifications/notify.js";
import { orderEmail } from "./order-email.js";

vi.mock("../../lib/mailer.js", () => ({ sendMail: vi.fn() }));
const mailed = vi.mocked(sendMail);

useTestDb();
beforeEach(async () => {
  await Promise.all([Order.deleteMany({}), Package.deleteMany({}), User.deleteMany({})]);
});

const sara = { name: "Sara Karimi", email: "sara@example.com", locale: "en" as const };

/** SA-10482 as in the Cart, Payment and E-Order frames. */
async function sa10482(user = new Types.ObjectId(), discount?: { code: string; cents: number }) {
  const order = await Order.create({
    number: "SA-10482",
    user,
    address: {
      label: "home",
      fullName: "Sara Karimi",
      street: "60 Meter Street",
      building: "Building 12, Floor 3",
      city: "Erbil",
      country: "Iraq",
    },
    discount,
    itemsTotalCents: 109200,
    shippingCents: 499,
    totalCents: 109699,
    walletCents: 25000,
    cardCents: 84699,
    paymentIntentId: "pi_order",
    createdAt: new Date("2026-12-12T10:42:00Z"),
  });
  const pkg = (store: string, title: string, priceCents: number, extra: object, ship = 0) => ({
    order: order._id,
    user,
    store: new Types.ObjectId(),
    storeSnapshot: { name: store, slug: store.toLowerCase(), isPlatform: false },
    items: [{ offer: new Types.ObjectId(), title, priceCents, quantity: 1, ...extra }],
    itemsTotalCents: priceCents,
    shippingCents: ship,
    discountShareCents: 0,
    commissionPercent: 5,
    commissionCents: 0,
  });
  const packages = await Package.create([
    pkg(
      "TechHaus",
      "iPhone 16 Pro",
      89900,
      {
        condition: "new",
        options: [
          { label: "Storage", value: "256 GB" },
          { label: "Colour", value: "Graphite" },
        ],
        image: "https://img.example.com/nova.png",
      },
      499,
    ),
    pkg("SecondLife", "Marshall Monitor III A.N.C.", 15400, {
      condition: "used",
      grade: "good",
      image: "data:image/svg+xml,<svg/>",
    }),
    pkg("Mobile Hub", "Xiaomi Smart LED Bulb, 2-pack", 3900, { condition: "new" }),
  ]);
  return { order, packages };
}

describe("orderEmail", () => {
  it("matches the E-Order frame for SA-10482", async () => {
    const { order, packages } = await sa10482();
    const mail = orderEmail(order, packages, sara, "Visa •• 4242");
    expect(mail.to).toBe("sara@example.com");
    expect(mail.subject).toBe("Your order SA-10482 is placed");
    expect(mail.html).toContain("3 packages from 3 sellers. Total $1,096.99.");
    expect(mail.html).toContain("Thanks, Sara. Your order is in.");
    expect(mail.text).toContain("Order SA-10482 · placed 12 Dec 2026, 10:42 UTC. It ships as 3");
    for (const part of [
      "iPhone 16 Pro, 256 GB, Graphite",
      "TechHaus · New",
      "$899.00",
      "SecondLife · Used, Good",
      "$154.00",
      "Mobile Hub · New",
      "$39.00",
      "Items (3)",
      "$1,092.00",
      "Shipping (3 packages)",
      "$4.99",
      "$1,096.99",
      "Paid from wallet",
      "$250.00",
      "Paid by Visa •• 4242",
      "$846.99",
      "Sara Karimi, 60 Meter Street, Building 12, Floor 3, Erbil, Iraq",
      'href="http://localhost:3000/account/orders/SA-10482"',
      'href="http://localhost:3000/account/notifications"',
    ]) {
      expect(mail.html).toContain(part);
    }
    expect(mail.text).toContain("Paid by Visa •• 4242: $846.99");
    // Only https pictures; the drawing is a grey tile.
    expect(mail.html).toContain('src="https://img.example.com/nova.png"');
    expect(mail.html).not.toContain("data:image");
    expect(mail.html).not.toContain("Discount");
  });

  it("is in the buyer's language, right to left with Persian digits", async () => {
    const { order, packages } = await sa10482();
    const mail = orderEmail(order, packages, { ...sara, name: "سارا کریمی", locale: "fa" });
    expect(mail.subject).toBe("سفارش SA-10482 ثبت شد");
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toContain("ممنون سارا، سفارش شما ثبت شد.");
    expect(mail.html).toContain("۱٬۰۹۶٫۹۹");
    expect(mail.html).toContain("دست‌دوم، خوب");
    expect(mail.html).toContain("پرداخت با کارت");
    expect(mail.html).toContain("ارسال (۳ بسته)");
    expect(mail.html).toContain("http://localhost:3000/fa/account/orders/SA-10482");
  });

  it("shows the discount, says card without a brand, and escapes what buyers type", async () => {
    const { order, packages } = await sa10482(undefined, { code: "WELCOME10", cents: 1000 });
    const mail = orderEmail(order, packages.slice(0, 1), { ...sara, name: "<b>Sara</b>" });
    expect(mail.html).toContain("Discount (WELCOME10)");
    expect(mail.html).toContain("−$10.00");
    expect(mail.html).toContain("Paid by card");
    expect(mail.html).toContain("1 package from 1 seller");
    expect(mail.html).toContain("Shipping (1 package)");
    expect(mail.html).not.toContain("<b>Sara</b>");
  });
});

describe("every language", () => {
  it.each(["en", "fa", "ar", "ckb"] as const)("%s fills every placeholder", async (locale) => {
    const { order, packages } = await sa10482(undefined, { code: "WELCOME10", cents: 1000 });
    for (const pkgs of [packages, packages.slice(0, 1)]) {
      const mail = orderEmail(order, pkgs, { ...sara, locale }, "Visa •• 4242");
      expect(`${mail.subject}${mail.html}${mail.text}`).not.toMatch(/\{[a-z]+\}/);
    }
  });
});

describe("the order_placed email copy", () => {
  beforeEach(() => {
    mailed.mockReset();
    vi.restoreAllMocks();
  });

  it("sends it with the card's brand and last 4 digits from Stripe", async () => {
    const user = await User.create(sara);
    const retrieve = vi
      .spyOn(stripe!.paymentMethods, "retrieve")
      .mockResolvedValue({ card: { brand: "visa", last4: "4242" } } as never);
    const { order } = await sa10482(user._id);
    await notify(user._id, "order_placed", { order: order.number }, { paymentMethodId: "pm_card" });
    expect(retrieve).toHaveBeenCalledWith("pm_card");
    expect(mailed).toHaveBeenCalledOnce();
    expect(mailed.mock.calls[0]![0].html).toContain("Paid by Visa •• 4242");
  });

  it("says card when Stripe can't answer", async () => {
    const user = await User.create(sara);
    vi.spyOn(stripe!.paymentMethods, "retrieve").mockRejectedValue(new Error("down"));
    await sa10482(user._id);
    await notify(user._id, "order_placed", { order: "SA-10482" }, { paymentMethodId: "pm_card" });
    expect(mailed.mock.calls[0]![0].html).toContain("Paid by card");
  });

  it("sends nothing to an account without an email", async () => {
    const user = await User.create({ name: "Telegram user", telegramId: "42" });
    await sa10482(user._id);
    await notify(user._id, "order_placed", { order: "SA-10482" });
    expect(mailed).not.toHaveBeenCalled();
  });

  it("follows the Orders email switch (decided by the owner, 23 Dec 2026)", async () => {
    const user = await User.create({ ...sara, notificationPrefs: { email: { orders: false } } });
    await sa10482(user._id);
    await notify(user._id, "order_placed", { order: "SA-10482" });
    expect(mailed).not.toHaveBeenCalled();
  });

  it("never throws when the email fails", async () => {
    const user = await User.create(sara);
    mailed.mockRejectedValueOnce(new Error("smtp down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sa10482(user._id);
    await expect(notify(user._id, "order_placed", { order: "SA-10482" })).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});
