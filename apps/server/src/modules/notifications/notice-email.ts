import { env } from "../../lib/env.js";
import type { Mail } from "../../lib/mailer.js";
import { count, escapeHtml, intl, money, numbering } from "../orders/order-email.js";
import { Package, type RETURN_REASONS } from "../orders/order.model.js";
import type { Locale, UserDoc } from "../users/user.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import type { Kind, NotificationData } from "./notification.model.js";

type Recipient = Pick<UserDoc, "_id" | "name" | "email" | "locale">;
type Notice = {
  subject: string;
  preview: string;
  title: string;
  body: string;
  after?: string;
  button: string;
};
type Step = "paid" | "checking" | "sending" | "delivered";

type Strings = {
  package_cancelled: Notice;
  return_requested: Notice;
  new_sign_in: Notice;
  password_changed: Notice;
  seller_approved: Notice;
  seller_rejected: Notice;
  admin_rejected: Notice;
  category_rejected: Notice;
  return_rejected: Notice;
  post_warned: Notice;
  posts: { review: string; question: string };
  shipped: Notice & { others: string; item: string };
  returned: Notice & {
    item: string;
    refund: string;
    refundedTo: string;
    wallet: string;
    balance: string;
  };
  steps: Record<Step, string>;
  today: string;
  reasons: Record<(typeof RETURN_REASONS)[number], string>;
  device: string;
  unknownDevice: string;
  footer: { why: string; choose: string; security: string; demo: string };
};

// {placeholders} are filled in by fill(). Words in <b>…</b> are made bold in the HTML.
// shortcut: fa, ar and ckb were written without a native reviewer; have one check them before launch.
const copy: Record<Locale, Strings> = {
  en: {
    package_cancelled: {
      subject: "Package {n} of {order} is cancelled",
      preview: "{refund} is back in your wallet.",
      title: "Package {n} is cancelled",
      body: "You cancelled package {n} of order {order}, sold by {store}. We put <b>{refund}</b> back in your Dukan wallet; you can spend it right away.",
      button: "Open my wallet",
    },
    return_requested: {
      subject: "We got your return request for {item}",
      preview: "Order {order}, sold by {store}.",
      title: "Return requested",
      body: "You asked to return <b>{item}</b> from order {order}, sold by {store}. Once it is approved, the money goes back to your Dukan wallet and we email you.",
      button: "See the order",
    },
    new_sign_in: {
      subject: "New sign-in to your Dukan account",
      preview: "From {device}.",
      title: "New sign-in",
      body: "Your account was just signed in from <b>{device}</b>. If this was you, there is nothing to do.",
      after: "If it was not you, reset your password now: that signs out every other device.",
      button: "Review your devices",
    },
    password_changed: {
      subject: "Your Dukan password was changed",
      preview: "Your other devices were signed out.",
      title: "Password changed",
      body: "The password for {email} was just changed, and your other devices were signed out.",
      after: "If you did not do this, reset your password now from the sign-in page.",
      button: "Open profile and security",
    },
    seller_approved: {
      subject: "Your store {store} is open on Dukan",
      preview: "Add your first offer from the seller panel.",
      title: "You are a seller now",
      body: "We approved your request: <b>{store}</b> is open on Dukan. Add your first offer from the seller panel; buyers see it at once.",
      button: "Open the seller panel",
    },
    shipped: {
      subject: "{store} sent package {n} of {order}",
      preview: "Your {item} is on the way.",
      title: "Package {n} is on the way",
      body: "{store} sent your package today.",
      item: "Package {n} of {total} · sold by {store}",
      others:
        "Your other {k} packages, from {stores}, move on their own; we email you when each one ships.",
      button: "Track this package",
    },
    returned: {
      subject: "Your return is approved: {refund} is in your wallet",
      preview: "Refund for {item}, order {order}.",
      title: "Your return is approved",
      body: "We refunded <b>{refund}</b> to your Dukan wallet. You can spend it right away or use it at checkout next time.",
      item: "Order {order} · sold by {store} · reason: {reason}",
      refund: "Refund",
      refundedTo: "Refunded to",
      wallet: "Dukan wallet",
      balance: "Wallet balance now",
      button: "Open my wallet",
    },
    seller_rejected: {
      subject: "Your seller request for {store} was not approved",
      preview: "Reason from the admin: {reason}",
      title: "Seller request not approved",
      body: "We could not approve <b>{store}</b> this time. Reason from the admin: {reason}. You can fix it and send a new request.",
      button: "Open my requests",
    },
    admin_rejected: {
      subject: "Your admin request was not approved",
      preview: "Reason from the admin: {reason}",
      title: "Admin request not approved",
      body: "A Super-admin turned down your request to become an admin. Reason from the admin: {reason}.",
      after: "You can send a new request at any time.",
      button: "Open my requests",
    },
    category_rejected: {
      subject: "Your category request {name} was not added",
      preview: "Reason from the admin: {reason}",
      title: "Category not added",
      body: "We did not add <b>{name}</b> to the catalog. Reason from the admin: {reason}. Pick the closest category for your product, or ask for another one.",
      button: "Open my products",
    },
    return_rejected: {
      subject: "Your return of {item} was not approved",
      preview: "Order {order}, sold by {store}.",
      title: "Return not approved",
      body: "We could not approve the return of <b>{item}</b> from order {order}, sold by {store}. Reason from the admin: {reason}. Nothing was refunded.",
      button: "See the order",
    },
    post_warned: {
      subject: "We hid {post} on Dukan",
      preview: "Other shoppers reported it.",
      title: "We hid {post}",
      body: "A moderator hid {post} about <b>{item}</b> after other shoppers reported it.",
      after:
        "Please keep posts about the product: no links, contact details or claims without proof. Accounts that keep breaking these rules can be blocked.",
      button: "See my posts",
    },
    posts: {
      review: "your review",
      question: "your question",
    },
    steps: { paid: "Paid", checking: "Checking", sending: "Sending", delivered: "Delivered" },
    today: "today",
    reasons: {
      changed_mind: "changed my mind",
      damaged: "arrived damaged",
      not_as_described: "not as described",
      wrong_item: "wrong item",
    },
    device: "{browser} on {system}",
    unknownDevice: "a new device",
    footer: {
      why: "You get this email because you have a Dukan account.",
      choose: "Choose which emails you get",
      security: "Security emails like this one are always sent and cannot be turned off.",
      demo: "Dukan · Erbil, Iraq · Demo store: payments run in MockGateway test mode, no real money moves.",
    },
  },
  fa: {
    package_cancelled: {
      subject: "مرسوله {n} سفارش {order} لغو شد",
      preview: "{refund} به کیف پول شما برگشت.",
      title: "مرسوله {n} لغو شد",
      body: "شما مرسوله {n} سفارش {order} از فروشنده {store} را لغو کردید. <b>{refund}</b> به کیف پول Dukan شما برگشت و همین حالا می‌توانید از آن استفاده کنید.",
      button: "باز کردن کیف پول",
    },
    return_requested: {
      subject: "درخواست مرجوعی {item} را دریافت کردیم",
      preview: "سفارش {order}، فروشنده {store}.",
      title: "درخواست مرجوعی ثبت شد",
      body: "شما درخواست مرجوعی <b>{item}</b> از سفارش {order} (فروشنده {store}) را ثبت کردید. پس از تأیید، مبلغ به کیف پول Dukan شما برمی‌گردد و به شما ایمیل می‌زنیم.",
      button: "دیدن سفارش",
    },
    new_sign_in: {
      subject: "ورود تازه به حساب Dukan شما",
      preview: "از {device}.",
      title: "ورود تازه",
      body: "همین الان با <b>{device}</b> وارد حساب شما شدند. اگر خودتان بودید، کاری لازم نیست.",
      after:
        "اگر شما نبودید، همین حالا رمز عبورتان را بازنشانی کنید؛ با این کار همه دستگاه‌های دیگر خارج می‌شوند.",
      button: "بررسی دستگاه‌ها",
    },
    password_changed: {
      subject: "رمز عبور Dukan شما تغییر کرد",
      preview: "دستگاه‌های دیگر شما خارج شدند.",
      title: "رمز عبور تغییر کرد",
      body: "رمز عبور {email} همین الان تغییر کرد و دستگاه‌های دیگر شما از حساب خارج شدند.",
      after: "اگر این کار را شما نکرده‌اید، همین حالا از صفحه ورود رمز عبورتان را بازنشانی کنید.",
      button: "باز کردن نمایه و امنیت",
    },
    seller_approved: {
      subject: "فروشگاه {store} شما در Dukan باز شد",
      preview: "اولین پیشنهاد خود را از پنل فروشنده اضافه کنید.",
      title: "حالا فروشنده هستید",
      body: "درخواست شما تأیید شد: <b>{store}</b> در Dukan باز است. اولین پیشنهاد خود را از پنل فروشنده اضافه کنید؛ خریداران همان لحظه آن را می‌بینند.",
      button: "باز کردن پنل فروشنده",
    },
    shipped: {
      subject: "{store} مرسوله {n} سفارش {order} را فرستاد",
      preview: "{item} شما در راه است.",
      title: "مرسوله {n} در راه است",
      body: "{store} امروز مرسوله شما را فرستاد.",
      item: "مرسوله {n} از {total} · فروشنده {store}",
      others:
        "{k} مرسوله دیگر شما از {stores} خودکار پیش می‌روند؛ با ارسال هر کدام به شما ایمیل می‌زنیم.",
      button: "پیگیری این مرسوله",
    },
    returned: {
      subject: "مرجوعی شما تأیید شد: {refund} در کیف پول شماست",
      preview: "بازپرداخت {item}، سفارش {order}.",
      title: "مرجوعی شما تأیید شد",
      body: "<b>{refund}</b> به کیف پول Dukan شما بازگشت. همین حالا یا در خرید بعدی می‌توانید از آن استفاده کنید.",
      item: "سفارش {order} · فروشنده {store} · دلیل: {reason}",
      refund: "بازپرداخت",
      refundedTo: "واریز به",
      wallet: "کیف پول Dukan",
      balance: "موجودی کنونی کیف پول",
      button: "باز کردن کیف پول",
    },
    seller_rejected: {
      subject: "درخواست فروشندگی {store} تأیید نشد",
      preview: "دلیل از طرف مدیر: {reason}",
      title: "درخواست فروشندگی تأیید نشد",
      body: "این بار نتوانستیم <b>{store}</b> را تأیید کنیم. دلیل از طرف مدیر: {reason}. می‌توانید آن را اصلاح کنید و درخواست تازه‌ای بفرستید.",
      button: "باز کردن درخواست‌های من",
    },
    admin_rejected: {
      subject: "درخواست مدیریت شما تأیید نشد",
      preview: "دلیل از طرف مدیر: {reason}",
      title: "درخواست مدیریت تأیید نشد",
      body: "یک مدیر کل درخواست شما برای مدیر شدن را رد کرد. دلیل از طرف مدیر: {reason}.",
      after: "هر زمان بخواهید می‌توانید درخواست تازه‌ای بفرستید.",
      button: "باز کردن درخواست‌های من",
    },
    category_rejected: {
      subject: "دسته‌بندی درخواستی {name} اضافه نشد",
      preview: "دلیل از طرف مدیر: {reason}",
      title: "دسته‌بندی اضافه نشد",
      body: "<b>{name}</b> را به کاتالوگ اضافه نکردیم. دلیل از طرف مدیر: {reason}. نزدیک‌ترین دسته‌بندی را برای محصولتان انتخاب کنید یا دسته‌بندی دیگری درخواست دهید.",
      button: "باز کردن محصولات من",
    },
    return_rejected: {
      subject: "مرجوعی {item} تأیید نشد",
      preview: "سفارش {order}، فروشنده {store}.",
      title: "مرجوعی تأیید نشد",
      body: "نتوانستیم مرجوعی <b>{item}</b> از سفارش {order} (فروشنده {store}) را تأیید کنیم. دلیل از طرف مدیر: {reason}. مبلغی بازگردانده نشد.",
      button: "دیدن سفارش",
    },
    post_warned: {
      subject: "{post} در Dukan پنهان شد",
      preview: "خریداران دیگر آن را گزارش کردند.",
      title: "{post} پنهان شد",
      body: "پس از گزارش خریداران دیگر، یک ناظر {post} درباره <b>{item}</b> را پنهان کرد.",
      after:
        "لطفاً مطالب را درباره خود محصول بنویسید: بدون لینک، اطلاعات تماس یا ادعای بدون مدرک. حساب‌هایی که بارها این قوانین را زیر پا بگذارند ممکن است مسدود شوند.",
      button: "دیدن مطالب من",
    },
    posts: {
      review: "دیدگاه شما",
      question: "پرسش شما",
    },
    steps: {
      paid: "پرداخت‌شده",
      checking: "در حال بررسی",
      sending: "در حال ارسال",
      delivered: "تحویل‌شده",
    },
    today: "امروز",
    reasons: {
      changed_mind: "نظرم عوض شد",
      damaged: "آسیب‌دیده رسید",
      not_as_described: "مطابق توضیحات نبود",
      wrong_item: "کالای اشتباه",
    },
    device: "{browser} روی {system}",
    unknownDevice: "یک دستگاه تازه",
    footer: {
      why: "این ایمیل را دریافت می‌کنید چون حساب Dukan دارید.",
      choose: "انتخاب ایمیل‌هایی که دریافت می‌کنید",
      security: "ایمیل‌های امنیتی مانند این همیشه فرستاده می‌شوند و نمی‌توان آن‌ها را خاموش کرد.",
      demo: "Dukan · اربیل، عراق · فروشگاه نمایشی: پرداخت‌ها در حالت آزمایشی MockGateway انجام می‌شوند و هیچ پول واقعی جابه‌جا نمی‌شود.",
    },
  },
  ar: {
    package_cancelled: {
      subject: "أُلغي الطرد {n} من الطلب {order}",
      preview: "عاد {refund} إلى محفظتك.",
      title: "أُلغي الطرد {n}",
      body: "ألغيت الطرد {n} من الطلب {order} الذي يبيعه {store}. أعدنا <b>{refund}</b> إلى محفظة Dukan، ويمكنك إنفاقه فورًا.",
      button: "افتح محفظتي",
    },
    return_requested: {
      subject: "استلمنا طلب إرجاع {item}",
      preview: "الطلب {order}، البائع {store}.",
      title: "طُلب الإرجاع",
      body: "طلبت إرجاع <b>{item}</b> من الطلب {order} الذي يبيعه {store}. بعد الموافقة يعود المبلغ إلى محفظة Dukan ونرسل إليك بريدًا.",
      button: "عرض الطلب",
    },
    new_sign_in: {
      subject: "تسجيل دخول جديد إلى حساب Dukan",
      preview: "من {device}.",
      title: "تسجيل دخول جديد",
      body: "سُجّل الدخول إلى حسابك للتو من <b>{device}</b>. إن كنت أنت، فلا داعي لأي إجراء.",
      after:
        "إن لم تكن أنت، أعد تعيين كلمة المرور الآن: سيؤدي ذلك إلى تسجيل الخروج من كل الأجهزة الأخرى.",
      button: "راجع أجهزتك",
    },
    password_changed: {
      subject: "تغيّرت كلمة مرور Dukan",
      preview: "سُجّل خروج أجهزتك الأخرى.",
      title: "تغيّرت كلمة المرور",
      body: "تغيّرت للتو كلمة مرور {email}، وسُجّل خروج أجهزتك الأخرى.",
      after: "إن لم تفعل ذلك، أعد تعيين كلمة المرور الآن من صفحة تسجيل الدخول.",
      button: "افتح الملف الشخصي والأمان",
    },
    seller_approved: {
      subject: "متجرك {store} مفتوح الآن على Dukan",
      preview: "أضف عرضك الأول من لوحة البائع.",
      title: "أصبحت بائعًا الآن",
      body: "وافقنا على طلبك: <b>{store}</b> مفتوح الآن على Dukan. أضف عرضك الأول من لوحة البائع، وسيراه المشترون فورًا.",
      button: "افتح لوحة البائع",
    },
    shipped: {
      subject: "أرسل {store} الطرد {n} من الطلب {order}",
      preview: "{item} في الطريق إليك.",
      title: "الطرد {n} في الطريق",
      body: "أرسل {store} طردك اليوم.",
      item: "الطرد {n} من {total} · يبيعه {store}",
      others: "طرودك الأخرى ({k}) من {stores} تتقدّم تلقائيًا؛ نرسل إليك بريدًا عند شحن كل منها.",
      button: "تتبّع هذا الطرد",
    },
    returned: {
      subject: "تمت الموافقة على الإرجاع: {refund} في محفظتك",
      preview: "استرداد {item}، الطلب {order}.",
      title: "تمت الموافقة على الإرجاع",
      body: "أعدنا <b>{refund}</b> إلى محفظة Dukan. يمكنك إنفاقه فورًا أو استخدامه عند الدفع في المرة القادمة.",
      item: "الطلب {order} · يبيعه {store} · السبب: {reason}",
      refund: "الاسترداد",
      refundedTo: "أُعيد إلى",
      wallet: "محفظة Dukan",
      balance: "رصيد المحفظة الآن",
      button: "افتح محفظتي",
    },
    seller_rejected: {
      subject: "لم تتم الموافقة على طلب البائع لـ {store}",
      preview: "السبب من المشرف: {reason}",
      title: "لم تتم الموافقة على طلب البائع",
      body: "لم نتمكن من الموافقة على <b>{store}</b> هذه المرة. السبب من المشرف: {reason}. يمكنك تصحيحه وإرسال طلب جديد.",
      button: "افتح طلباتي",
    },
    admin_rejected: {
      subject: "لم تتم الموافقة على طلب الإدارة",
      preview: "السبب من المشرف: {reason}",
      title: "لم تتم الموافقة على طلب الإدارة",
      body: "رفض أحد المشرفين العامين طلبك لتصبح مشرفًا. السبب من المشرف: {reason}.",
      after: "يمكنك إرسال طلب جديد في أي وقت.",
      button: "افتح طلباتي",
    },
    category_rejected: {
      subject: "لم تتم إضافة الفئة المطلوبة {name}",
      preview: "السبب من المشرف: {reason}",
      title: "لم تتم إضافة الفئة",
      body: "لم نضف <b>{name}</b> إلى الكتالوج. السبب من المشرف: {reason}. اختر أقرب فئة لمنتجك، أو اطلب فئة أخرى.",
      button: "افتح منتجاتي",
    },
    return_rejected: {
      subject: "لم تتم الموافقة على إرجاع {item}",
      preview: "الطلب {order}، من {store}.",
      title: "لم تتم الموافقة على الإرجاع",
      body: "لم نتمكن من الموافقة على إرجاع <b>{item}</b> من الطلب {order}، من {store}. السبب من المشرف: {reason}. لم يُسترد أي مبلغ.",
      button: "عرض الطلب",
    },
    post_warned: {
      subject: "أخفينا {post} على Dukan",
      preview: "أبلغ عنه متسوقون آخرون.",
      title: "تم إخفاء {post}",
      body: "أخفى أحد المشرفين {post} عن <b>{item}</b> بعد أن أبلغ عنه متسوقون آخرون.",
      after:
        "يُرجى أن تكون المنشورات عن المنتج نفسه: بلا روابط أو بيانات اتصال أو ادعاءات بلا دليل. قد يُحظر الحساب الذي يكرر مخالفة هذه القواعد.",
      button: "عرض منشوراتي",
    },
    posts: {
      review: "تقييمك",
      question: "سؤالك",
    },
    steps: { paid: "مدفوع", checking: "قيد التحقق", sending: "قيد الشحن", delivered: "تم التسليم" },
    today: "اليوم",
    reasons: {
      changed_mind: "غيّرت رأيي",
      damaged: "وصل تالفًا",
      not_as_described: "لا يطابق الوصف",
      wrong_item: "منتج خاطئ",
    },
    device: "{browser} على {system}",
    unknownDevice: "جهاز جديد",
    footer: {
      why: "تصلك هذه الرسالة لأن لديك حسابًا في Dukan.",
      choose: "اختر الرسائل التي تصلك",
      security: "تُرسل رسائل الأمان مثل هذه دائمًا ولا يمكن إيقافها.",
      demo: "Dukan · أربيل، العراق · متجر تجريبي: تتم المدفوعات في وضع الاختبار في MockGateway ولا تُنقل أي أموال حقيقية.",
    },
  },
  ckb: {
    package_cancelled: {
      subject: "پاکێتی {n}ی داواکاری {order} هەڵوەشایەوە",
      preview: "{refund} گەڕایەوە بۆ جزدانەکەت.",
      title: "پاکێتی {n} هەڵوەشایەوە",
      body: "تۆ پاکێتی {n}ی داواکاری {order}ت هەڵوەشاندەوە کە {store} دەیفرۆشێت. <b>{refund}</b> گەڕایەوە بۆ جزدانی Dukan و دەتوانیت یەکسەر خەرجی بکەیت.",
      button: "کردنەوەی جزدانەکەم",
    },
    return_requested: {
      subject: "داوای گەڕاندنەوەی {item}مان وەرگرت",
      preview: "داواکاری {order}، فرۆشیار {store}.",
      title: "داوای گەڕاندنەوە کرا",
      body: "داوای گەڕاندنەوەی <b>{item}</b>ت کرد لە داواکاری {order} کە {store} دەیفرۆشێت. دوای پەسەندکردن پارەکە دەگەڕێتەوە بۆ جزدانی Dukan و ئیمەیڵت بۆ دەنێرین.",
      button: "بینینی داواکاری",
    },
    new_sign_in: {
      subject: "چوونەژوورەوەی نوێ بۆ هەژماری Dukan",
      preview: "لە {device}.",
      title: "چوونەژوورەوەی نوێ",
      body: "ئێستا لە <b>{device}</b>ەوە چوونە ناو هەژمارەکەت. ئەگەر خۆت بوویت، پێویست بە هیچ ناکات.",
      after:
        "ئەگەر تۆ نەبوویت، ئێستا وشەی نهێنییەکەت ڕێکبخەرەوە: ئەمە هەموو ئامێرەکانی تر دەردەکات.",
      button: "پێداچوونەوەی ئامێرەکان",
    },
    password_changed: {
      subject: "وشەی نهێنیی Dukanەکەت گۆڕدرا",
      preview: "ئامێرەکانی ترت دەرکران.",
      title: "وشەی نهێنی گۆڕدرا",
      body: "وشەی نهێنیی {email} ئێستا گۆڕدرا و ئامێرەکانی ترت دەرکران.",
      after: "ئەگەر تۆ ئەمەت نەکردووە، ئێستا لە پەڕەی چوونەژوورەوە وشەی نهێنییەکەت ڕێکبخەرەوە.",
      button: "کردنەوەی پرۆفایل و ئاسایش",
    },
    seller_approved: {
      subject: "فرۆشگاکەت {store} لە Dukan کرایەوە",
      preview: "یەکەم پێشکەشکراوت لە پانێڵی فرۆشیار زیاد بکە.",
      title: "ئێستا فرۆشیاریت",
      body: "داواکارییەکەت پەسەند کرا: <b>{store}</b> لە Dukan کراوەیە. یەکەم پێشکەشکراوت لە پانێڵی فرۆشیار زیاد بکە؛ کڕیاران دەستبەجێ دەیبینن.",
      button: "پانێڵی فرۆشیار بکەرەوە",
    },
    shipped: {
      subject: "{store} پاکێتی {n}ی داواکاری {order}ی نارد",
      preview: "{item}ەکەت لە ڕێگادایە.",
      title: "پاکێتی {n} لە ڕێگادایە",
      body: "{store} ئەمڕۆ پاکێتەکەتی نارد.",
      item: "پاکێتی {n} لە {total} · فرۆشیار {store}",
      others:
        "{k} پاکێتەکەی ترت لە {stores} خۆکارانە پێش دەکەون؛ کاتێک هەریەکەیان نێردرا ئیمەیڵت بۆ دەنێرین.",
      button: "بەدواداچوونی ئەم پاکێتە",
    },
    returned: {
      subject: "گەڕاندنەوەکەت پەسەند کرا: {refund} لە جزدانەکەتدایە",
      preview: "گەڕاندنەوەی پارەی {item}، داواکاری {order}.",
      title: "گەڕاندنەوەکەت پەسەند کرا",
      body: "<b>{refund}</b>مان گەڕاندەوە بۆ جزدانی Dukan. دەتوانیت یەکسەر خەرجی بکەیت یان لە کڕینی داهاتوودا بەکاری بهێنیت.",
      item: "داواکاری {order} · فرۆشیار {store} · هۆکار: {reason}",
      refund: "گەڕاندنەوەی پارە",
      refundedTo: "گەڕێندرایەوە بۆ",
      wallet: "جزدانی Dukan",
      balance: "باڵانسی ئێستای جزدان",
      button: "کردنەوەی جزدانەکەم",
    },
    seller_rejected: {
      subject: "داواکاریی فرۆشیاریی {store} پەسەند نەکرا",
      preview: "هۆکار لە بەڕێوەبەرەوە: {reason}",
      title: "داواکاریی فرۆشیاری پەسەند نەکرا",
      body: "ئەم جارە نەمانتوانی <b>{store}</b> پەسەند بکەین. هۆکار لە بەڕێوەبەرەوە: {reason}. دەتوانیت چاکی بکەیت و داواکارییەکی نوێ بنێریت.",
      button: "داواکارییەکانم بکەرەوە",
    },
    admin_rejected: {
      subject: "داواکاریی بەڕێوەبەرایەتییەکەت پەسەند نەکرا",
      preview: "هۆکار لە بەڕێوەبەرەوە: {reason}",
      title: "داواکاریی بەڕێوەبەرایەتی پەسەند نەکرا",
      body: "بەڕێوەبەرێکی گشتی داواکارییەکەتی بۆ بوون بە بەڕێوەبەر ڕەت کردەوە. هۆکار لە بەڕێوەبەرەوە: {reason}.",
      after: "هەر کاتێک بتەوێت دەتوانیت داواکارییەکی نوێ بنێریت.",
      button: "داواکارییەکانم بکەرەوە",
    },
    category_rejected: {
      subject: "پۆلی داواکراوی {name} زیاد نەکرا",
      preview: "هۆکار لە بەڕێوەبەرەوە: {reason}",
      title: "پۆل زیاد نەکرا",
      body: "<b>{name}</b>مان بۆ کاتالۆگ زیاد نەکرد. هۆکار لە بەڕێوەبەرەوە: {reason}. نزیکترین پۆل بۆ بەرهەمەکەت هەڵبژێرە، یان داوای پۆلێکی تر بکە.",
      button: "بەرهەمەکانم بکەرەوە",
    },
    return_rejected: {
      subject: "گەڕاندنەوەی {item} پەسەند نەکرا",
      preview: "داواکاری {order}، فرۆشیار {store}.",
      title: "گەڕاندنەوە پەسەند نەکرا",
      body: "نەمانتوانی گەڕاندنەوەی <b>{item}</b> لە داواکاری {order} کە {store} دەیفرۆشێت پەسەند بکەین. هۆکار لە بەڕێوەبەرەوە: {reason}. هیچ پارەیەک نەگەڕێندرایەوە.",
      button: "بینینی داواکاری",
    },
    post_warned: {
      subject: "{post} لە Dukan شاردرایەوە",
      preview: "کڕیارانی تر ڕاپۆرتیان کرد.",
      title: "{post} شاردرایەوە",
      body: "دوای ئەوەی کڕیارانی تر ڕاپۆرتیان کرد، چاودێرێک {post} دەربارەی <b>{item}</b> شاردەوە.",
      after:
        "تکایە بابەتەکان دەربارەی خودی بەرهەمەکە بنووسە: بێ بەستەر، زانیاریی پەیوەندی یان بانگەشەی بێ بەڵگە. ئەو هەژمارانەی بەردەوام ئەم یاسایانە دەشکێنن لەوانەیە ڕابگیرێن.",
      button: "بابەتەکانم ببینە",
    },
    posts: {
      review: "هەڵسەنگاندنەکەت",
      question: "پرسیارەکەت",
    },
    steps: {
      paid: "پارەدراو",
      checking: "لە پشکنیندا",
      sending: "لە ناردندا",
      delivered: "گەیەندراو",
    },
    today: "ئەمڕۆ",
    reasons: {
      changed_mind: "بیروڕام گۆڕا",
      damaged: "تێکچوو گەیشت",
      not_as_described: "وەک وەسفەکە نییە",
      wrong_item: "بەرهەمی هەڵە",
    },
    device: "{browser} لەسەر {system}",
    unknownDevice: "ئامێرێکی نوێ",
    footer: {
      why: "ئەم ئیمەیڵەت پێدەگات چونکە هەژماری Dukanت هەیە.",
      choose: "هەڵبژاردنی ئەو ئیمەیڵانەی پێت دەگات",
      security: "ئیمەیڵە ئاسایشییەکانی وەک ئەمە هەمیشە دەنێردرێن و ناکوژێنەوە.",
      demo: "Dukan · هەولێر، عێراق · فرۆشگای نمایشی: پارەدانەکان لە دۆخی تاقیکردنەوەی MockGateway دان و هیچ پارەیەکی ڕاستەقینە ناجوڵێت.",
    },
  },
};

// First match wins: Edge, Opera and Samsung also say "Chrome", and Chrome also says "Safari".
// The same list as the website's device names (apps/client views/profile/device.ts).
const browsers: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const systems: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];
const find = (list: [RegExp, string][], ua: string) => list.find(([re]) => re.test(ua))?.[1];

/** "Chrome on Windows", or "a new device" when the user agent says too little. */
export function deviceName(ua: string, locale: Locale) {
  const browser = find(browsers, ua);
  const system = find(systems, ua);
  const t = copy[locale];
  if (!browser && !system) return t.unknownDevice;
  if (!browser || !system) return (browser ?? system)!;
  return t.device.replace("{browser}", browser).replace("{system}", system);
}

const day = (date: Date, locale: Locale) =>
  new Intl.DateTimeFormat(intl[locale], {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    numberingSystem: numbering[locale],
  }).format(date);

const fill = (s: string, values: Record<string, string>) =>
  s.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
// Escapes, then turns <b>…</b> back into bold
const rich = (s: string) =>
  escapeHtml(s).replaceAll("&#60;b&#62;", "<b>").replaceAll("&#60;/b&#62;", "</b>");
const plain = (s: string) => s.replaceAll("<b>", "").replaceAll("</b>", "");

type Block = { html: string; text: string };

/** The shared frame of every notice: wordmark, title, body blocks, one red button, footer. */
function layout(
  to: Recipient,
  n: Notice,
  values: Record<string, string>,
  path: string,
  { security = false, blocks = [] as Block[] } = {},
): Mail {
  const { locale } = to;
  const t = copy[locale];
  const rtl = locale !== "en";
  const prefix = locale === "en" ? "" : `/${locale}`;
  const url = `${env.APP_URL}${prefix}${path}`;
  const settingsUrl = `${env.APP_URL}${prefix}/account/notifications`;
  const font = rtl ? "Vazirmatn,Tahoma,Arial,sans-serif" : "'Plus Jakarta Sans',Arial,sans-serif";
  const f = (s: string) => fill(s, values);
  // The template's own <b> is kept; the values are escaped on their own, so typed text stays text
  const html = (s: string) =>
    rich(s).replace(/\{(\w+)\}/g, (all, key: string) =>
      values[key] === undefined ? all : escapeHtml(values[key]),
    );
  const p = (s: string, color: string) =>
    `<p style="margin:0 0 20px;font-size:15px;line-height:23px;color:${color}">${html(s)}</p>`;
  const footer = security
    ? escapeHtml(t.footer.security)
    : `${escapeHtml(t.footer.why)} <a href="${settingsUrl}" style="color:#374151;text-decoration:underline">${escapeHtml(t.footer.choose)}</a>.`;

  const page = `<!doctype html>
<html lang="${locale}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${escapeHtml(f(n.subject))}</title></head>
<body style="margin:0;background:#ECEEF1">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(f(n.preview))}</div>
<div style="max-width:600px;margin:0 auto;padding:24px 16px 40px;font-family:${font};color:#0F1115">
<div style="background:#fff;border-radius:20px;padding:36px 40px">
<p style="margin:0 0 20px;font-weight:800;font-size:20px;letter-spacing:-0.03em"><span dir="ltr">Dukan</span></p>
<h1 style="margin:0 0 20px;font-size:26px;line-height:32px;font-weight:800">${escapeHtml(f(n.title))}</h1>
${p(n.body, "#374151")}
${blocks.map((b) => b.html).join("\n")}
${n.after ? p(n.after, "#6B7280") : ""}
<a href="${url}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#E5243B;color:#fff;font-weight:700;font-size:15px;text-decoration:none">${escapeHtml(n.button)}</a>
</div>
<p style="margin:16px 0 0;padding:0 8px;font-size:12px;line-height:18px;color:#6B7280;text-align:center">${footer}<br>${escapeHtml(t.footer.demo)}</p>
</div>
</body></html>`;

  const text = [
    f(n.title),
    plain(f(n.body)),
    ...blocks.map((b) => b.text),
    ...(n.after ? [plain(f(n.after))] : []),
    `${n.button}: ${url}`,
    security ? t.footer.security : `${t.footer.choose}: ${settingsUrl}`,
    t.footer.demo,
  ].join("\n\n");
  return { to: to.email!, subject: f(n.subject), html: page, text };
}

/** One item line, as on E-Shipped and E-Return: picture, name, small line, price. */
function itemBlock(
  name: string,
  sub: string,
  price: string,
  image: string | undefined,
  end: string,
): Block {
  const thumb = image?.startsWith("https://")
    ? `<img src="${escapeHtml(image)}" width="56" height="56" alt="" style="display:block;border-radius:12px;background:#F6F7F9;object-fit:contain">`
    : `<div style="width:56px;height:56px;border-radius:12px;background:#F6F7F9"></div>`;
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse"><tr>
<td width="56" style="padding:12px 0;border-top:1px solid #F1F2F4">${thumb}</td>
<td style="padding:12px 14px;border-top:1px solid #F1F2F4"><b style="display:block;font-size:14px;line-height:19px">${escapeHtml(name)}</b><span style="font-size:12.5px;color:#6B7280">${escapeHtml(sub)}</span></td>
<td style="padding:12px 0;border-top:1px solid #F1F2F4;text-align:${end};white-space:nowrap"><b dir="ltr" style="font-size:14px">${price}</b></td>
</tr></table>`,
    text: `${name} (${sub}): ${price}`,
  };
}

/** E-Shipped: the package's four steps, its items, and a word about the other packages. */
async function shippedMail(to: Recipient, data: NotificationData) {
  const t = copy[to.locale];
  const pkg = await Package.findById(data.packageId);
  if (!pkg) return undefined;
  const all = await Package.find({ order: pkg.order }).sort({ _id: 1 });
  const n = all.findIndex((p) => p._id.equals(pkg._id)) + 1;
  const end = to.locale === "en" ? "right" : "left";
  const others = all.filter(
    (p) => !p._id.equals(pkg._id) && (p.status === "paid" || p.status === "checking"),
  );
  const values = {
    store: pkg.storeSnapshot?.name ?? "",
    n: count(n, to.locale),
    order: String(data.order),
    total: count(all.length, to.locale),
    item: pkg.items[0]?.title ?? "",
    k: count(others.length, to.locale),
    stores: [...new Set(others.map((p) => p.storeSnapshot?.name ?? ""))].join(
      to.locale === "en" ? " and " : "، ",
    ),
  };

  const steps: Step[] = ["paid", "checking", "sending", "delivered"];
  const at = (s: Step) => pkg.history.find((h) => h.status === s)?.at;
  const cells = steps
    .map((s) => {
      const done = s !== "delivered" && !!at(s);
      const when = s === "sending" ? t.today : at(s) ? day(at(s)!, to.locale) : "";
      return `<td width="25%" style="text-align:center;padding:0 4px">
<div style="width:28px;height:28px;margin:0 auto 6px;border-radius:50%;background:${done ? "#E5243B" : "#E1E3E8"};color:#fff;font-size:15px;line-height:28px">${done ? "&#10003;" : "&nbsp;"}</div>
<b style="display:block;font-size:12.5px">${escapeHtml(t.steps[s])}</b><span style="font-size:11.5px;color:#6B7280">${escapeHtml(when)}</span></td>`;
    })
    .join("");
  const progress: Block = {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#F6F7F9;border-radius:16px;padding:18px 8px">${`<tr>${cells}</tr>`}</table>`,
    text: steps.map((s) => t.steps[s]).join(" → "),
  };
  const items = pkg.items.map((i) =>
    itemBlock(
      [i.title, ...i.options.map((o) => o.value)].filter(Boolean).join(", "),
      fill(t.shipped.item, values),
      money(i.priceCents * i.quantity, to.locale),
      i.image ?? undefined,
      end,
    ),
  );
  const rest: Block[] = others.length
    ? [
        {
          html: `<p style="margin:0 0 20px;font-size:15px;line-height:23px;color:#6B7280">${escapeHtml(fill(t.shipped.others, values))}</p>`,
          text: fill(t.shipped.others, values),
        },
      ]
    : [];
  return layout(to, t.shipped, values, `/account/orders/${data.order}`, {
    blocks: [progress, ...items, ...rest],
  });
}

/** E-Return: the item, the refund and the wallet balance after it. */
async function returnedMail(to: Recipient, data: NotificationData) {
  const t = copy[to.locale];
  const pkg = await Package.findById(data.packageId);
  if (!pkg) return undefined;
  const wallet = await Wallet.findOne({ kind: "user", owner: to._id });
  const end = to.locale === "en" ? "right" : "left";
  const refund = money(Number(data.refundCents), to.locale);
  const reason = pkg.returnRequest?.reason;
  const values = {
    refund,
    item: String(data.item),
    order: String(data.order),
    store: pkg.storeSnapshot?.name ?? "",
    reason: reason ? t.reasons[reason] : "",
  };
  const rows: [string, string, boolean?][] = [
    [t.returned.refund, refund],
    [t.returned.refundedTo, t.returned.wallet],
    [t.returned.balance, money(wallet?.availableCents ?? 0, to.locale), true],
  ];
  const summary: Block = {
    html: `<div style="margin:0 0 20px;background:#F6F7F9;border-radius:16px;padding:14px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows
      .map(([label, value, strong]) => {
        const style = strong
          ? "padding:12px 0 6px;border-top:1px solid #ECEDF0;font-size:16px;font-weight:800;color:#0F1115"
          : "padding:6px 0;font-size:14px;color:#374151";
        return `<tr><td style="${style}">${escapeHtml(label)}</td><td style="${style};text-align:${end}">${escapeHtml(value)}</td></tr>`;
      })
      .join("")}</table></div>`,
    text: rows.map(([l, v]) => `${l}: ${v}`).join("\n"),
  };
  const item = pkg.items[0];
  return layout(to, t.returned, values, "/account/wallet", {
    blocks: [
      itemBlock(values.item, fill(t.returned.item, values), refund, item?.image ?? undefined, end),
      summary,
    ],
  });
}

/**
 * The email copy of a notification, in the user's language, or undefined when its kind has
 * none here (the order confirmation is built by orderPlacedMail).
 */
export async function noticeMail(kind: Kind, to: Recipient, data: NotificationData) {
  if (!to.email) return undefined;
  const t = copy[to.locale];
  const m = (cents: unknown) => money(Number(cents), to.locale);
  const reason = String(data.reason ?? "");
  switch (kind) {
    case "package_cancelled":
      return layout(
        to,
        t.package_cancelled,
        {
          n: count(Number(data.package), to.locale),
          order: String(data.order),
          store: String(data.store),
          refund: m(data.refundCents),
        },
        "/account/wallet",
      );
    case "return_requested":
      return layout(
        to,
        t.return_requested,
        { item: String(data.item), order: String(data.order), store: String(data.store) },
        `/account/orders/${data.order}`,
      );
    case "new_sign_in":
      return layout(
        to,
        t.new_sign_in,
        { device: deviceName(String(data.device ?? ""), to.locale) },
        "/account/profile",
        { security: true },
      );
    case "password_changed":
      return layout(to, t.password_changed, { email: to.email }, "/account/profile", {
        security: true,
      });
    case "package_sent":
      return shippedMail(to, data);
    case "return_refunded":
      return returnedMail(to, data);
    case "seller_approved":
      return layout(to, t.seller_approved, { store: String(data.store) }, "/seller/dashboard");
    case "seller_rejected":
      return layout(
        to,
        t.seller_rejected,
        { store: String(data.store), reason },
        "/account/requests",
      );
    case "admin_rejected":
      return layout(to, t.admin_rejected, { reason }, "/account/requests");
    case "category_rejected":
      return layout(
        to,
        t.category_rejected,
        { name: String(data.name), reason },
        "/seller/products",
      );
    case "return_rejected":
      return layout(
        to,
        t.return_rejected,
        { item: String(data.item), order: String(data.order), store: String(data.store), reason },
        `/account/orders/${data.order}`,
      );
    case "post_warned":
      return layout(
        to,
        t.post_warned,
        {
          post: t.posts[data.post === "question" ? "question" : "review"],
          item: String(data.item),
        },
        data.post === "question" ? "/account/questions" : "/account/reviews",
        { security: true },
      );
    default:
      return undefined;
  }
}

/** Every language's copy, for the test that checks no string is missing. */
export const noticeCopy = copy;
