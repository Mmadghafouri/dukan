import { env } from "../../lib/env.js";
import { sendMail, type Mail } from "../../lib/mailer.js";
import { stripe } from "../../lib/stripe.js";
import { User, type Locale } from "../users/user.model.js";
import { Package, type Order } from "./order.model.js";

type OrderDoc = InstanceType<typeof Order>;
type PackageDoc = InstanceType<typeof Package>;

type Strings = {
  subject: string;
  preview: (n: number, k: string, total: string) => string;
  title: string;
  intro: (n: number, k: string) => string;
  items: string;
  shipping: (n: number, k: string) => string;
  discount: string;
  total: string;
  wallet: string;
  card: string;
  cardOf: string;
  to: string;
  track: string;
  condition: Record<"new" | "used" | "like_new" | "good" | "fair", string>;
  footer: [string, string, string];
};

// {number}, {date}, {name}, {count}, {code} and {card} are filled in by orderEmail.
// shortcut: fa, ar and ckb were written without a native reviewer; have one check them before launch.
const copy: Record<Locale, Strings> = {
  en: {
    subject: "Your order {number} is placed",
    preview: (n, k, total) =>
      n === 1
        ? `1 package from 1 seller. Total ${total}.`
        : `${k} packages from ${k} sellers. Total ${total}.`,
    title: "Thanks, {name}. Your order is in.",
    intro: (n, k) =>
      n === 1
        ? "Order {number} · placed {date}. It ships as 1 package, and you can follow it in your account."
        : `Order {number} · placed {date}. It ships as ${k} packages, one from each seller, and you can follow each one in your account.`,
    items: "Items ({count})",
    shipping: (n, k) => (n === 1 ? "Shipping (1 package)" : `Shipping (${k} packages)`),
    discount: "Discount ({code})",
    total: "Total",
    wallet: "Paid from wallet",
    card: "Paid by card",
    cardOf: "Paid by {card}",
    to: "Delivering to",
    track: "Track your order",
    condition: { new: "New", used: "Used", like_new: "Like new", good: "Good", fair: "Fair" },
    footer: [
      "You get this email because you have a Dukan account.",
      "Choose which emails you get",
      "Dukan · Erbil, Iraq · Demo store: payments run in Stripe test mode, no real money moves.",
    ],
  },
  fa: {
    subject: "سفارش {number} ثبت شد",
    preview: (n, k, total) => `${k} بسته از ${k} فروشنده. جمع کل ${total}.`,
    title: "ممنون {name}، سفارش شما ثبت شد.",
    intro: (n, k) =>
      `سفارش {number} · ثبت‌شده در {date}. این سفارش در ${k} بسته فرستاده می‌شود و می‌توانید هر بسته را در حسابتان دنبال کنید.`,
    items: "کالاها ({count})",
    shipping: (n, k) => `ارسال (${k} بسته)`,
    discount: "تخفیف ({code})",
    total: "جمع کل",
    wallet: "پرداخت از کیف پول",
    card: "پرداخت با کارت",
    cardOf: "پرداخت با {card}",
    to: "ارسال به",
    track: "پیگیری سفارش",
    condition: { new: "نو", used: "دست‌دوم", like_new: "در حد نو", good: "خوب", fair: "متوسط" },
    footer: [
      "این ایمیل را می‌گیرید چون در Dukan حساب دارید.",
      "انتخاب ایمیل‌هایی که می‌گیرید",
      "Dukan · اربیل، عراق · فروشگاه نمایشی: پرداخت‌ها در حالت آزمایشی Stripe انجام می‌شوند و هیچ پول واقعی جابه‌جا نمی‌شود.",
    ],
  },
  ar: {
    subject: "تم تقديم طلبك {number}",
    preview: (n, k, total) => `عدد الطرود: ${k}، من ${k} بائع. المجموع ${total}.`,
    title: "شكرًا {name}، تم استلام طلبك.",
    intro: (n, k) =>
      `الطلب {number} · قُدّم في {date}. يُشحن في طرود عددها ${k}، طرد من كل بائع، ويمكنك متابعة كل طرد في حسابك.`,
    items: "المنتجات ({count})",
    shipping: (n, k) => `الشحن (عدد الطرود: ${k})`,
    discount: "الخصم ({code})",
    total: "المجموع",
    wallet: "مدفوع من المحفظة",
    card: "مدفوع بالبطاقة",
    cardOf: "مدفوع بـ {card}",
    to: "التوصيل إلى",
    track: "تتبّع طلبك",
    condition: { new: "جديد", used: "مستعمل", like_new: "كالجديد", good: "جيد", fair: "مقبول" },
    footer: [
      "تصلك هذه الرسالة لأن لديك حسابًا في Dukan.",
      "اختر الرسائل التي تصلك",
      "Dukan · أربيل، العراق · متجر تجريبي: تتم المدفوعات في وضع الاختبار في Stripe، ولا تنتقل أموال حقيقية.",
    ],
  },
  ckb: {
    subject: "داواکارییەکەت {number} تۆمار کرا",
    preview: (n, k, total) => `${k} پاکێت لە ${k} فرۆشیار. کۆی گشتی ${total}.`,
    title: "سوپاس {name}، داواکارییەکەت گەیشت.",
    intro: (n, k) =>
      `داواکاری {number} · تۆمارکراو لە {date}. لە ${k} پاکێتدا دەنێردرێت، هەر فرۆشیارێک یەک پاکێت، و دەتوانیت هەر یەکێکیان لە هەژمارەکەتدا بەدوادا بچیت.`,
    items: "کاڵاکان ({count})",
    shipping: (n, k) => `ناردن (${k} پاکێت)`,
    discount: "داشکاندن ({code})",
    total: "کۆی گشتی",
    wallet: "دراوە لە جزدان",
    card: "دراوە بە کارت",
    cardOf: "دراوە بە {card}",
    to: "گەیاندن بۆ",
    track: "بەدواداچوونی داواکاری",
    condition: {
      new: "نوێ",
      used: "بەکارهاتوو",
      like_new: "وەک نوێ",
      good: "باش",
      fair: "مامناوەند",
    },
    footer: [
      "ئەم ئیمەیڵەت پێدەگات چونکە هەژمارت لە Dukan هەیە.",
      "ئەو ئیمەیڵانە هەڵبژێرە کە پێت دەگەن",
      "Dukan · هەولێر، عێراق · فرۆشگای نموونەیی: پارەدان لە دۆخی تاقیکردنەوەی Stripe دایە، هیچ پارەیەکی ڕاستەقینە ناگوازرێتەوە.",
    ],
  },
};

// The website's digits (PRD, Languages); Kurdish borrows Arabic locale data, as on the client.
const numbering: Record<Locale, string> = { en: "latn", fa: "arabext", ar: "arab", ckb: "arab" };
const intl: Record<Locale, string> = { en: "en-GB", fa: "fa", ar: "ar", ckb: "ar" };

const money = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(intl[locale], {
    style: "currency",
    currency: "USD",
    numberingSystem: numbering[locale],
  })
    .format(cents / 100)
    .replace("US$", () => "$");
const count = (n: number, locale: Locale) =>
  new Intl.NumberFormat(intl[locale], { numberingSystem: numbering[locale] }).format(n);
// UTC, like the website's dates (decided by the owner, 22 Dec 2026).
const when = (date: Date, locale: Locale) =>
  `${new Intl.DateTimeFormat(intl[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
    numberingSystem: numbering[locale],
  }).format(date)} UTC`;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The E-Order email for a placed order, in the buyer's language. `card` is like "Visa •• 4242". */
export function orderEmail(
  order: OrderDoc,
  packages: PackageDoc[],
  to: { name: string; email: string; locale: Locale },
  card?: string,
): Mail {
  const { locale } = to;
  const t = copy[locale];
  const n = packages.length;
  const k = count(n, locale);
  const m = (cents: number) => money(cents, locale);
  const itemCount = packages.reduce(
    (sum, p) => sum + p.items.reduce((s, i) => s + i.quantity, 0),
    0,
  );
  const fill = (s: string) =>
    s
      .replaceAll("{number}", order.number)
      .replaceAll("{date}", when(order.createdAt, locale))
      .replaceAll("{name}", to.name.split(/\s+/)[0] ?? to.name)
      .replaceAll("{count}", count(itemCount, locale))
      .replaceAll("{code}", order.discount?.code ?? "")
      .replaceAll("{card}", card ?? "");
  const h = (s: string) => escapeHtml(fill(s));
  const rtl = locale !== "en";
  const comma = rtl ? "، " : ", ";
  const prefix = locale === "en" ? "" : `/${locale}`;
  const trackUrl = `${env.APP_URL}${prefix}/account/orders/${order.number}`;
  const settingsUrl = `${env.APP_URL}${prefix}/account/notifications`;
  const a = order.address ?? {};
  const address = [a.fullName, a.street, a.building, a.city, a.country].filter(Boolean).join(comma);

  const lines = packages.flatMap((p) =>
    p.items.map((i) => {
      const name = [i.title, ...i.options.map((o) => o.value)].filter(Boolean).join(comma);
      const condition =
        i.condition === "used" && i.grade
          ? `${t.condition.used}${comma}${t.condition[i.grade]}`
          : i.condition
            ? t.condition[i.condition]
            : "";
      const sub = [p.storeSnapshot?.name, condition].filter(Boolean).join(" · ");
      const qty = i.quantity > 1 ? ` × ${count(i.quantity, locale)}` : "";
      return { name: name + qty, sub, price: m(i.priceCents * i.quantity), image: i.image };
    }),
  );
  const totals: [string, string, boolean?][] = [
    [t.items, m(order.itemsTotalCents)],
    [t.shipping(n, k), m(order.shippingCents)],
    ...(order.discount?.code
      ? [[t.discount, `−${m(order.discount.cents)}`] as [string, string]]
      : []),
    [t.total, m(order.totalCents), true],
    ...(order.walletCents > 0 ? [[t.wallet, m(order.walletCents)] as [string, string]] : []),
    ...(order.cardCents > 0
      ? [[card ? t.cardOf : t.card, m(order.cardCents)] as [string, string]]
      : []),
  ];

  // Email clients drop flexbox, web fonts, SVG and data: images, so the frame is rebuilt with
  // tables and inline styles, and only https pictures are shown.
  const font = rtl ? "Vazirmatn,Tahoma,Arial,sans-serif" : "'Plus Jakarta Sans',Arial,sans-serif";
  const end = rtl ? "left" : "right";
  const thumb = (src?: string | null) =>
    src?.startsWith("https://")
      ? `<img src="${escapeHtml(src)}" width="56" height="56" alt="" style="display:block;border-radius:12px;background:#F6F7F9;object-fit:contain">`
      : `<div style="width:56px;height:56px;border-radius:12px;background:#F6F7F9"></div>`;
  const itemRows = lines
    .map(
      (l) => `<tr>
<td width="56" style="padding:12px 0;border-top:1px solid #F1F2F4">${thumb(l.image)}</td>
<td style="padding:12px 14px;border-top:1px solid #F1F2F4"><b style="display:block;font-size:14px;line-height:19px">${escapeHtml(l.name)}</b><span style="font-size:12.5px;color:#6B7280">${escapeHtml(l.sub)}</span></td>
<td style="padding:12px 0;border-top:1px solid #F1F2F4;text-align:${end};white-space:nowrap"><b dir="ltr" style="font-size:14px">${l.price}</b></td>
</tr>`,
    )
    .join("\n");
  const totalRows = totals
    .map(([label, value, strong]) => {
      const style = strong
        ? "padding:12px 0 6px;border-top:1px solid #ECEDF0;font-size:16px;font-weight:800;color:#0F1115"
        : "padding:6px 0;font-size:14px;color:#374151";
      return `<tr><td style="${style}">${h(label)}</td><td dir="ltr" style="${style};text-align:${end}">${value}</td></tr>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="${locale}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${h(t.subject)}</title></head>
<body style="margin:0;background:#ECEEF1">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(t.preview(n, k, m(order.totalCents)))}</div>
<div style="max-width:600px;margin:0 auto;padding:24px 16px 40px;font-family:${font};color:#0F1115">
<div style="background:#fff;border-radius:20px;padding:36px 40px">
<p style="margin:0 0 20px;font-weight:800;font-size:20px;letter-spacing:-0.03em"><span dir="ltr">store<span style="color:#6B7280;font-weight:600">app</span></span></p>
<h1 style="margin:0 0 20px;font-size:26px;line-height:32px;font-weight:800">${h(t.title)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:23px;color:#374151">${h(t.intro(n, k))}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse">
${itemRows}
</table>
<div style="margin:0 0 20px;background:#F6F7F9;border-radius:16px;padding:14px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
${totalRows}
</table>
</div>
<p style="margin:0 0 20px;font-size:14px;line-height:21px;color:#374151"><b style="display:block;color:#0F1115;margin-bottom:2px">${h(t.to)}</b>${escapeHtml(address)}</p>
<a href="${trackUrl}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#E5243B;color:#fff;font-weight:700;font-size:15px;text-decoration:none">${h(t.track)}</a>
</div>
<p style="margin:16px 0 0;padding:0 8px;font-size:12px;line-height:18px;color:#6B7280;text-align:center">${h(t.footer[0])} <a href="${settingsUrl}" style="color:#374151;text-decoration:underline">${h(t.footer[1])}</a>.<br>${h(t.footer[2])}</p>
</div>
</body></html>`;

  const text = [
    fill(t.title),
    fill(t.intro(n, k)),
    lines.map((l) => `${l.name} (${l.sub}): ${l.price}`).join("\n"),
    totals.map(([label, value]) => `${fill(label)}: ${value}`).join("\n"),
    `${t.to}: ${address}`,
    `${t.track}: ${trackUrl}`,
    t.footer[2],
  ].join("\n\n");
  return { to: to.email, subject: fill(t.subject), html, text };
}

/** "Visa •• 4242" from Stripe, or undefined if Stripe can't say. */
async function cardLabel(paymentMethodId: string) {
  try {
    const { card } = await stripe!.paymentMethods.retrieve(paymentMethodId);
    if (!card) return undefined;
    return `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} •• ${card.last4}`;
  } catch {
    return undefined;
  }
}

/**
 * Sends the order confirmation to the buyer. Never throws: the order is placed whether or not the
 * email goes out. `paymentMethodId` is the card's, for the "Paid by Visa •• 4242" line.
 */
export async function sendOrderEmail(order: OrderDoc, paymentMethodId?: string) {
  try {
    const user = await User.findById(order.user);
    if (!user?.email) return;
    const packages = await Package.find({ order: order._id }).sort({ _id: 1 });
    const card = paymentMethodId && stripe ? await cardLabel(paymentMethodId) : undefined;
    // shortcut: sent while the buyer waits (about a second over Gmail); move to a QStash job if
    // checkout feels slow.
    await sendMail(
      orderEmail(
        order,
        packages,
        { name: user.name, email: user.email, locale: user.locale },
        card,
      ),
    );
  } catch (err) {
    console.error(`[mail] order email for ${order.number} failed`, err);
  }
}
