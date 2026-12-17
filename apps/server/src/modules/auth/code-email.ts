import type { Mail } from "../../lib/mailer.js";
import type { LOCALES } from "../users/user.model.js";
import type { CodePurpose } from "./email-code.model.js";

type Locale = (typeof LOCALES)[number];
type Copy = { subject: string; preview: string; title: string; body: string; after: string };
type Strings = { works: string; footer: [string, string] } & Record<CodePurpose, Copy>;

// {code}, {name} and {email} are filled in by codeEmail.
// shortcut: fa, ar and ckb were written without a native reviewer; have one check them before launch.
const copy: Record<Locale, Strings> = {
  en: {
    works: "Works for 10 minutes",
    footer: [
      "Security emails like this one are always sent and cannot be turned off.",
      "storeapp · Erbil, Iraq · Demo store: payments run in Stripe test mode, no real money moves.",
    ],
    verify: {
      subject: "{code} is your storeapp code",
      preview: "Enter it to finish creating your account.",
      title: "Confirm your email",
      body: "Hi {name}, enter this code in storeapp to finish creating your account.",
      after:
        "Did not ask for this? You can ignore this email. Someone may have typed your address by mistake, and no account is made without the code.",
    },
    signin: {
      subject: "{code} is your storeapp code",
      preview: "Enter it to sign in.",
      title: "Your sign-in code",
      body: "Hi {name}, enter this code in storeapp to sign in.",
      after:
        "Did not ask for this? You can ignore this email. No one can sign in without the code.",
    },
    reset: {
      subject: "Reset your storeapp password",
      preview: "Your code is {code}. It works for 10 minutes.",
      title: "Reset your password",
      body: "Hi {name}, someone asked to reset the password for {email}. Enter this code in storeapp to set a new one.",
      after:
        "Setting a new password signs you out on your other devices. If this was not you, ignore this email; your password stays the same.",
    },
  },
  fa: {
    works: "۱۰ دقیقه اعتبار دارد",
    footer: [
      "ایمیل‌های امنیتی مانند این همیشه فرستاده می‌شوند و نمی‌توان آن‌ها را خاموش کرد.",
      "storeapp · اربیل، عراق · فروشگاه نمایشی: پرداخت‌ها در حالت آزمایشی Stripe انجام می‌شوند و هیچ پول واقعی جابه‌جا نمی‌شود.",
    ],
    verify: {
      subject: "کد storeapp شما: {code}",
      preview: "آن را وارد کنید تا ساخت حسابتان تمام شود.",
      title: "ایمیل خود را تأیید کنید",
      body: "سلام {name}، این کد را در storeapp وارد کنید تا ساخت حسابتان تمام شود.",
      after:
        "شما درخواست نکرده‌اید؟ می‌توانید این ایمیل را نادیده بگیرید. شاید کسی نشانی شما را اشتباهی وارد کرده باشد و بدون این کد هیچ حسابی ساخته نمی‌شود.",
    },
    signin: {
      subject: "کد storeapp شما: {code}",
      preview: "آن را وارد کنید تا وارد شوید.",
      title: "کد ورود شما",
      body: "سلام {name}، این کد را در storeapp وارد کنید تا وارد شوید.",
      after:
        "شما درخواست نکرده‌اید؟ می‌توانید این ایمیل را نادیده بگیرید. بدون این کد کسی نمی‌تواند وارد شود.",
    },
    reset: {
      subject: "بازنشانی رمز عبور storeapp",
      preview: "کد شما {code} است و ۱۰ دقیقه اعتبار دارد.",
      title: "رمز عبور خود را بازنشانی کنید",
      body: "سلام {name}، کسی درخواست بازنشانی رمز عبور {email} را داده است. این کد را در storeapp وارد کنید تا رمز تازه‌ای بگذارید.",
      after:
        "با گذاشتن رمز تازه، از دستگاه‌های دیگرتان خارج می‌شوید. اگر این درخواست از شما نبوده، این ایمیل را نادیده بگیرید؛ رمز عبورتان تغییر نمی‌کند.",
    },
  },
  ar: {
    works: "صالح لمدة 10 دقائق",
    footer: [
      "تُرسل رسائل الأمان مثل هذه دائمًا ولا يمكن إيقافها.",
      "storeapp · أربيل، العراق · متجر تجريبي: تتم المدفوعات في وضع الاختبار في Stripe، ولا تنتقل أموال حقيقية.",
    ],
    verify: {
      subject: "رمز storeapp الخاص بك: {code}",
      preview: "أدخله لإكمال إنشاء حسابك.",
      title: "أكّد بريدك الإلكتروني",
      body: "مرحبًا {name}، أدخل هذا الرمز في storeapp لإكمال إنشاء حسابك.",
      after:
        "لم تطلب هذا؟ يمكنك تجاهل هذه الرسالة. ربما كتب أحدهم عنوانك عن طريق الخطأ، ولا يُنشأ أي حساب دون الرمز.",
    },
    signin: {
      subject: "رمز storeapp الخاص بك: {code}",
      preview: "أدخله لتسجيل الدخول.",
      title: "رمز تسجيل الدخول",
      body: "مرحبًا {name}، أدخل هذا الرمز في storeapp لتسجيل الدخول.",
      after: "لم تطلب هذا؟ يمكنك تجاهل هذه الرسالة. لا يمكن لأحد تسجيل الدخول دون الرمز.",
    },
    reset: {
      subject: "إعادة تعيين كلمة مرور storeapp",
      preview: "رمزك هو {code}، وهو صالح لمدة 10 دقائق.",
      title: "أعد تعيين كلمة المرور",
      body: "مرحبًا {name}، طلب أحدهم إعادة تعيين كلمة المرور لـ {email}. أدخل هذا الرمز في storeapp لتعيين كلمة جديدة.",
      after:
        "تعيين كلمة مرور جديدة يسجّل خروجك من أجهزتك الأخرى. إذا لم تكن أنت، فتجاهل هذه الرسالة؛ ستبقى كلمة المرور كما هي.",
    },
  },
  ckb: {
    works: "بۆ 10 خولەک کار دەکات",
    footer: [
      "ئیمەیڵە ئاسایشییەکانی وەک ئەمە هەمیشە دەنێردرێن و ناتوانرێت بکوژێنرێنەوە.",
      "storeapp · هەولێر، عێراق · فرۆشگای نموونەیی: پارەدان لە دۆخی تاقیکردنەوەی Stripe دایە، هیچ پارەیەکی ڕاستەقینە ناگوازرێتەوە.",
    ],
    verify: {
      subject: "کۆدی storeapp: {code}",
      preview: "بینووسە بۆ تەواوکردنی دروستکردنی هەژمارەکەت.",
      title: "ئیمەیڵەکەت پشتڕاست بکەرەوە",
      body: "سڵاو {name}، ئەم کۆدە لە storeapp بنووسە بۆ تەواوکردنی دروستکردنی هەژمارەکەت.",
      after:
        "داوات نەکردووە؟ دەتوانیت ئەم ئیمەیڵە پشتگوێ بخەیت. لەوانەیە کەسێک بە هەڵە ناونیشانەکەتی نووسیبێت، و بێ کۆدەکە هیچ هەژمارێک دروست ناکرێت.",
    },
    signin: {
      subject: "کۆدی storeapp: {code}",
      preview: "بینووسە بۆ چوونەژوورەوە.",
      title: "کۆدی چوونەژوورەوەت",
      body: "سڵاو {name}، ئەم کۆدە لە storeapp بنووسە بۆ چوونەژوورەوە.",
      after:
        "داوات نەکردووە؟ دەتوانیت ئەم ئیمەیڵە پشتگوێ بخەیت. کەس ناتوانێت بێ کۆدەکە بچێتە ژوورەوە.",
    },
    reset: {
      subject: "وشەی نهێنی storeapp ڕێکبخەرەوە",
      preview: "کۆدەکەت {code}ـە و بۆ 10 خولەک کار دەکات.",
      title: "وشەی نهێنییەکەت ڕێکبخەرەوە",
      body: "سڵاو {name}، کەسێک داوای ڕێکخستنەوەی وشەی نهێنی بۆ {email} کردووە. ئەم کۆدە لە storeapp بنووسە بۆ دانانی وشەیەکی نوێ.",
      after:
        "دانانی وشەی نهێنی نوێ لە ئامێرەکانی ترت دەتباتە دەرەوە. ئەگەر تۆ نەبوویت، ئەم ئیمەیڵە پشتگوێ بخە؛ وشەی نهێنییەکەت وەک خۆی دەمێنێتەوە.",
    },
  },
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The E-Code (verify, signin) or E-Reset email, in the user's language. */
export function codeEmail(
  purpose: CodePurpose,
  locale: Locale,
  to: { name: string; email: string },
  code: string,
): Mail {
  const t = copy[locale];
  const c = t[purpose];
  const shown = `${code.slice(0, 3)} ${code.slice(3)}`;
  const fill = (s: string, esc: (v: string) => string) =>
    s
      .replaceAll("{code}", shown)
      .replaceAll("{name}", esc(to.name))
      .replaceAll("{email}", esc(to.email));
  const h = (s: string) => fill(s, escapeHtml);
  const rtl = locale !== "en";
  // Email clients drop flexbox, web fonts and SVG, so the frame is rebuilt with blocks and inline styles.
  const font = rtl ? "Vazirmatn,Tahoma,Arial,sans-serif" : "'Plus Jakarta Sans',Arial,sans-serif";
  const note =
    purpose === "reset"
      ? `<p style="margin:0;background:#F6F7F9;border-radius:14px;padding:14px 16px;font-size:13.5px;line-height:20px;color:#374151">${h(c.after)}</p>`
      : `<p style="margin:0;font-size:15px;line-height:23px;color:#6B7280">${h(c.after)}</p>`;

  const html = `<!doctype html>
<html lang="${locale}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${h(c.subject)}</title></head>
<body style="margin:0;background:#ECEEF1">
<div style="display:none;max-height:0;overflow:hidden">${h(c.preview)}</div>
<div style="max-width:600px;margin:0 auto;padding:24px 16px 40px;font-family:${font};color:#0F1115">
<div style="background:#fff;border-radius:20px;padding:36px 40px">
<p style="margin:0 0 20px;font-weight:800;font-size:20px;letter-spacing:-0.03em"><span dir="ltr">store<span style="color:#6B7280;font-weight:600">app</span></span></p>
<h1 style="margin:0 0 20px;font-size:26px;line-height:32px;font-weight:800">${h(c.title)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:23px;color:#374151">${h(c.body)}</p>
<div style="margin:0 0 20px;background:#F6F7F9;border-radius:16px;padding:20px;text-align:center">
<span dir="ltr" style="font-size:36px;font-weight:800;letter-spacing:.18em">${shown}</span>
<span style="display:block;margin-top:6px;font-size:13px;color:#6B7280">${h(t.works)}</span>
</div>
${note}
</div>
<p style="margin:16px 0 0;padding:0 8px;font-size:12px;line-height:18px;color:#6B7280;text-align:center">${h(t.footer[0])}<br>${h(t.footer[1])}</p>
</div>
</body></html>`;

  const text = [
    c.title,
    fill(c.body, String),
    shown,
    t.works,
    fill(c.after, String),
    t.footer[0],
  ].join("\n\n");
  return { to: to.email, subject: fill(c.subject, String), html, text };
}
