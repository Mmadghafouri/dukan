import type { GRADES } from "../modules/stores/offer.model.js";
import { digits, t, type Colour, type StoreKey, type Text } from "./catalog-data.js";
import type { Shape } from "./drawing.js";

// The shapes and helpers every product seed is written with, shared by the demo and the real products.

export type Axes = { colour?: Colour; storage?: string; memory?: string };
type Extra = { was?: number; stock?: number; note?: Text };
type OfferSeed = Extra & {
  store: StoreKey;
  axes: Axes;
  /** In whole dollars, like the design. */
  price: number;
  grade?: (typeof GRADES)[number];
};

export type ProductSeed = {
  title: Text;
  description: Text;
  brand: string;
  category: string;
  shape: Shape;
  /** The picture's colour when the buyer has no colour to pick. */
  colour?: Colour;
  /** A real photo for every colour: the file name, without .webp, under the client's /products/. */
  photo?: string;
  /** Average, number of ratings, number sold (five per rating when left out). */
  rating: [number, number, number?];
  values: Record<string, string | number | Text>;
  /** False for things sold without a seller warranty, such as clothes and books. */
  warranty?: false;
  offers: OfferSeed[];
};

export const fresh = (
  store: StoreKey,
  price: number,
  axes: Axes = {},
  extra: Extra = {},
): OfferSeed => ({
  store,
  price,
  axes,
  ...extra,
});
export const used = (
  store: StoreKey,
  grade: OfferSeed["grade"],
  price: number,
  axes: Axes = {},
  extra: Extra = {},
): OfferSeed => ({ store, grade, price, axes, ...extra });

export const oled = (hz: string) =>
  t(
    `OLED, ${hz} Hz`,
    `OLED، ${digits(hz, "۰")} هرتز`,
    `OLED، ${digits(hz, "٠")} هرتز`,
    `OLED، ${digits(hz, "٠")} هێرتز`,
  );
export const usbC = (n: number) =>
  t(
    `${n} USB-C, headphone jack`,
    `${digits(n, "۰")} درگاه USB-C، جک هدفون`,
    `${digits(n, "٠")} منافذ USB-C، منفذ سماعة`,
    `${digits(n, "٠")} دەرچەی USB-C، دەرچەی هێدفۆن`,
  );
export const cotton = t("Cotton", "پنبه", "قطن", "لۆکە");
export const fabric = t("Fabric", "پارچه", "قماش", "قوماش");
export const leather = t("Leather", "چرم", "جلد", "چەرم");
export const mesh = t("Mesh", "پارچه توری", "قماش شبكي", "قوماشی تۆڕی");
export const plastic = t("Plastic", "پلاستیک", "بلاستيك", "پلاستیک");
export const silicone = t("Silicone strap", "بند سیلیکونی", "سوار سيليكون", "قایشی سیلیکۆن");
export const steel = t("Stainless steel", "استیل ضدزنگ", "فولاذ مقاوم للصدأ", "ستیلی دژەژەنگ");

export type Tier = [Axes, number];
export type SellExtra = { hub?: boolean; used?: number };

export const fa = (n: number) => digits(String(n).replace(".", "٫"), "۰");
export const ku = (n: number) => digits(n, "٠");

/** One Dukan offer per colour and tier; Mobile Hub and a used SecondLife offer on the first. */
export function sell(colours: (Colour | undefined)[], tiers: Tier[], o: SellExtra = {}) {
  const withColour = (colour: Colour | undefined, axes: Axes) =>
    colour ? { ...axes, colour } : axes;
  const [axes0, price0] = tiers[0] ?? [{}, 0];
  const first = withColour(colours[0], axes0);
  return [
    ...colours.flatMap((c) =>
      tiers.map(([axes, price]) => fresh("dukan", price, withColour(c, axes))),
    ),
    ...(o.hub ? [fresh("mobilehub", price0 + 10, first)] : []),
    ...(o.used ? [used("secondlife", "good", o.used, first)] : []),
  ];
}

export const clean = (values: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as ProductSeed["values"];

/** The title in the four languages: the model name, after a word for what it is. */
export const named = (kind: [string, string, string], name: string) =>
  t(name, `${kind[0]} ${name}`, `${kind[1]} ${name}`, `${kind[2]} ${name}`);

export const K = {
  phone: ["گوشی", "هاتف", "مۆبایلی"],
  tablet: ["تبلت", "جهاز لوحي", "تابلێتی"],
  laptop: ["لپ‌تاپ", "حاسوب محمول", "لاپتۆپی"],
  headphones: ["هدفون", "سماعات", "هێدفۆنی"],
  earbuds: ["هندزفری", "سماعات", "ئێربەدزی"],
  watch: ["ساعت هوشمند", "ساعة ذكية", "کاتژمێری زیرەکی"],
  band: ["دستبند هوشمند", "سوار ذكي", "دەستبەندی زیرەکی"],
  charger: ["شارژر", "شاحن", "بارگاویکەری"],
  powerBank: ["پاوربانک", "باور بانك", "پاوەر بانکی"],
  tracker: ["ردیاب", "متتبع", "شوێنپێهەڵگری"],
  pen: ["قلم", "قلم", "قەڵەمی"],
  ssd: ["حافظه SSD", "قرص SSD", "بیرگەی SSD"],
  mouse: ["ماوس", "فأرة", "ماوسی"],
  jeans: ["شلوار جین", "بنطال جينز", "پانتۆڵی جینزی"],
  jacket: ["کاپشن", "جاكيت", "چاکەتی"],
  tshirt: ["تی‌شرت", "تيشيرت", "تیشێرتی"],
  hoodie: ["هودی", "هودي", "هوودی"],
  polo: ["پولوشرت", "قميص بولو", "پۆلۆی"],
  dress: ["پیراهن زنانه", "فستان", "کراسی ژنانەی"],
  shoes: ["کفش", "حذاء", "پێڵاوی"],
  boots: ["بوت", "حذاء بوت", "پۆستاڵی"],
  sandals: ["صندل", "صندل", "سەندەڵی"],
  bag: ["کوله‌پشتی", "حقيبة ظهر", "جانتای پشتی"],
  tote: ["کیف دستی", "حقيبة يد", "جانتای دەستی"],
  suitcase: ["چمدان", "حقيبة سفر", "جانتای گەشتی"],
  coffee: ["قهوه‌ساز", "آلة قهوة", "قاوەسازی"],
  fryer: ["سرخ‌کن بدون روغن", "قلاية هوائية", "سورکەرەوەی بێ ڕۆنی"],
  mixer: ["همزن کاسه‌دار", "عجانة", "تێکەڵکەری"],
  blender: ["مخلوط‌کن", "خلاط", "تێکەڵکەری"],
  bottle: ["لیوان سفری", "كوب سفر", "کوپی گەشتی"],
  bulb: ["لامپ هوشمند", "مصباح ذكي", "گڵۆپی زیرەکی"],
  lamp: ["چراغ هوشمند", "مصباح ذكي", "چرای زیرەکی"],
  speaker: ["اسپیکر هوشمند", "مكبر صوت ذكي", "بڵندگۆی زیرەکی"],
  display: ["نمایشگر هوشمند", "شاشة ذكية", "شاشەی زیرەکی"],
  doorbell: ["زنگ در هوشمند", "جرس باب ذكي", "زەنگی دەرگای زیرەکی"],
  thermostat: ["ترموستات هوشمند", "منظم حرارة ذكي", "گەرماپێوی زیرەکی"],
  cream: ["کرم", "كريم", "کرێمی"],
  serum: ["سرم", "سيروم", "سیرەمی"],
  sunscreen: ["ضدآفتاب", "واقي شمس", "دژەخۆری"],
  cleanser: ["شوینده", "غسول", "پاککەرەوەی"],
  perfume: ["عطر", "عطر", "بۆنی"],
  dumbbells: ["دمبل", "دمبل", "دەمبڵی"],
  mat: ["مت یوگا", "حصيرة يوغا", "ڕایەخی یۆگای"],
  massager: ["ماساژور", "جهاز تدليك", "ماساژکەری"],
  gel: ["ژل آبرسان", "جل مرطب", "جێڵی شێدارکەرەوەی"],
  exfoliant: ["لایه‌بردار", "مقشر", "توێکڵکەرەوەی"],
  essence: ["اسانس", "إسنس", "ئیسێنسی"],
  strap: ["کمربند ضربان قلب", "حزام نبض القلب", "پشتێنی لێدانی دڵی"],
  vest: ["جلیقه آب", "سترة ماء", "جلیقەی ئاوی"],
  trainer: ["تمرین معلق", "مدرب تعليق", "ڕاهێنەری هەڵواسراوی"],
  block: ["بلوک یوگا", "مكعب يوغا", "بلۆکی یۆگای"],
  flask: ["فلاسک", "قارورة", "فلاسکی"],
  kettlebell: ["کتل‌بل", "كيتلبل", "کێتڵبێڵی"],
  bands: ["کش ورزشی", "أحزمة مقاومة", "پەتی وەرزشی"],
  kettle: ["کتری برقی", "غلاية كهربائية", "کتڵی کارەبایی"],
  camera: ["دوربین هوشمند", "كاميرا ذكية", "کامێرای زیرەکی"],
  vacuum: ["جاروی رباتیک", "مكنسة روبوت", "گسکی ڕۆبۆتی"],
  purifier: ["تصفیه هوا", "منقي هواء", "پاککەرەوەی هەوای"],
  router: ["روتر", "راوتر", "ڕاوتەری"],
  tvbox: ["پخش‌کننده تلویزیون", "جهاز بث", "ئامێری پەخشی"],
  scale: ["ترازوی هوشمند", "ميزان ذكي", "تەرازووی زیرەکی"],
  scooter: ["اسکوتر برقی", "سكوتر كهربائي", "سکوتەری کارەبایی"],
  toner: ["تونر", "تونر", "تۆنەری"],
} satisfies Record<string, [string, string, string]>;

// Materials the seed did not have yet.
export const aluminium = t("Aluminium", "آلومینیوم", "ألومنيوم", "ئەلەمنیۆم");
export const titanium = t("Titanium", "تیتانیوم", "تيتانيوم", "تیتانیۆم");
export const denim = t("Denim", "جین", "دنيم", "جینز");
export const nylon = t("Nylon", "نایلون", "نايلون", "نایلۆن");
export const polyester = t("Polyester", "پلی‌استر", "بوليستر", "پۆلیستەر");
export const glass = t("Glass", "شیشه", "زجاج", "شووشە");
export const castIron = t("Cast iron", "چدن", "حديد زهر", "ئاسنی ڕێژراو");
export const cork = t("Cork and suede", "چوب‌پنبه و جیر", "فلين وجلد شامواه", "چۆپ و چەرمی نەرم");
export const rubber = t("Natural rubber", "لاستیک طبیعی", "مطاط طبيعي", "لاستیکی سروشتی");
export const foam = t("Foam", "فوم", "إسفنج", "سپۆنج");

export function phone(p: {
  brand: string;
  name: string;
  category?: "smartphones" | "foldables" | "tablets";
  screen: number;
  hz?: string;
  chip: string;
  cam?: number;
  battery?: number;
  watts?: number;
  sim?: "single" | "dual" | "esim";
  weight: number;
  rating?: [number, number];
  colours?: Colour[];
  tiers?: Tier[];
  o?: SellExtra;
  photo?: string;
}): ProductSeed {
  const category = p.category ?? "smartphones";
  const tablet = category === "tablets";
  const { cam, battery } = p;
  return {
    title: named(tablet ? K.tablet : K.phone, p.name),
    description: t(
      `A ${p.screen} inch screen, the ${p.chip} chip${cam ? ` and a ${cam} MP main camera` : ""}${battery ? `, with a ${battery.toLocaleString("en")} mAh battery` : ""}.`,
      `صفحه ${fa(p.screen)} اینچی، تراشه ${p.chip}${cam ? ` و دوربین اصلی ${fa(cam)} مگاپیکسلی` : ""}${battery ? `، با باتری ${fa(battery)} میلی‌آمپرساعتی` : ""}.`,
      `شاشة ${p.screen} بوصة ومعالج ${p.chip}${cam ? ` وكاميرا رئيسية ${cam} ميغابكسل` : ""}${battery ? `، مع بطارية ${battery} مللي أمبير` : ""}.`,
      `شاشەی ${ku(p.screen)} ئینجی، چیپی ${p.chip}${cam ? ` و کامێرای سەرەکی ${ku(cam)} مێگاپیکسڵ` : ""}${battery ? `، لەگەڵ باتری ${ku(battery)} میلی ئەمپێر` : ""}.`,
    ),
    brand: p.brand,
    category,
    shape: tablet ? "tablet" : category === "foldables" ? "fold" : "phone",
    rating: p.rating ?? [0, 0],
    values: clean({
      screenSize: p.screen,
      display: p.hz && oled(p.hz),
      chip: p.chip,
      mainCamera: cam,
      battery,
      charging: p.watts,
      sim: p.sim,
      weight: p.weight,
    }),
    photo: p.photo,
    offers: sell(p.colours ?? [], p.tiers ?? [], p.o),
  };
}

export const ram = (memory: 8 | 16 | 32, storage: "256gb" | "512gb" | "1tb"): Axes => ({
  memory: `${memory}gb`,
  storage,
});

export function laptop(p: {
  brand: string;
  name: string;
  screen: number;
  chip: string;
  hours?: number;
  ports: number;
  kg: number;
  rating?: [number, number];
  colours?: Colour[];
  tiers?: Tier[];
  o?: SellExtra;
  photo?: string;
}): ProductSeed {
  const { hours } = p;
  return {
    title: named(K.laptop, p.name),
    description: t(
      `A ${p.screen} inch laptop with the ${p.chip} chip${hours ? ` and up to ${hours} hours of battery` : ""}, weighing ${p.kg} kg.`,
      `لپ‌تاپ ${fa(p.screen)} اینچی با تراشه ${p.chip}${hours ? ` و تا ${fa(hours)} ساعت باتری` : ""}، به وزن ${fa(p.kg)} کیلوگرم.`,
      `حاسوب محمول ${p.screen} بوصة بمعالج ${p.chip}${hours ? ` وبطارية تدوم حتى ${hours} ساعة` : ""}، بوزن ${p.kg} كغ.`,
      `لاپتۆپێکی ${ku(p.screen)} ئینجی بە چیپی ${p.chip}${hours ? ` و تا ${ku(hours)} کاتژمێر باتری` : ""}، بە کێشی ${ku(p.kg)} کیلۆگرام.`,
    ),
    brand: p.brand,
    category: "laptops",
    shape: "laptop",
    rating: p.rating ?? [0, 0],
    values: clean({
      screenSize: p.screen,
      chip: p.chip,
      batteryLife: hours,
      ports: usbC(p.ports),
      weight: p.kg,
    }),
    photo: p.photo,
    offers: sell(p.colours ?? [], p.tiers ?? [], p.o),
  };
}

const EAR = {
  over_ear: ["Over-ear headphones", "هدفون دورگوشی", "سماعات فوق الأذن", "هێدفۆنی سەر گوێ"],
  on_ear: ["On-ear headphones", "هدفون روگوشی", "سماعات على الأذن", "هێدفۆنی لەسەر گوێ"],
  in_ear: ["Earbuds", "هندزفری توگوشی", "سماعات داخل الأذن", "ئێربەدزی ناو گوێ"],
} as const;

export function audio(p: {
  brand: string;
  name: string;
  type: keyof typeof EAR;
  nc: boolean;
  hours?: number;
  connection: "bluetooth" | "wired" | "both";
  weight?: number;
  rating?: [number, number];
  colours?: Colour[];
  price?: number;
  o?: SellExtra;
  photo?: string;
}): ProductSeed {
  const [en, faName, ar, ckb] = EAR[p.type];
  const h = p.hours;
  return {
    title: named(p.type === "in_ear" ? K.earbuds : K.headphones, p.name),
    description: t(
      `${en} with ${p.nc ? "noise cancelling and " : ""}${h ? `up to ${h} hours of battery` : "a wired connection"}.`,
      `${faName} با ${p.nc ? "حذف نویز و " : ""}${h ? `تا ${fa(h)} ساعت باتری` : "اتصال سیمی"}.`,
      `${ar} مع ${p.nc ? "إلغاء الضوضاء و" : ""}${h ? `بطارية تدوم حتى ${h} ساعة` : "اتصال سلكي"}.`,
      `${ckb} بە ${p.nc ? "لابردنی دەنگەدەنگ و " : ""}${h ? `تا ${ku(h)} کاتژمێر باتری` : "پەیوەندی وایەر"}.`,
    ),
    brand: p.brand,
    category: p.type === "in_ear" ? "earbuds" : "headphones",
    shape: p.type === "in_ear" ? "earbuds" : "headphones",
    rating: p.rating ?? [0, 0],
    values: clean({
      type: p.type,
      noiseCancelling: p.nc ? "yes" : "no",
      batteryLife: h,
      connection: p.connection,
      weight: p.weight,
    }),
    photo: p.photo,
    offers: sell(p.colours ?? [], [[{}, p.price ?? 0]], p.o),
  };
}

/** Anything of the General type: watches, accessories, fashion, home, beauty and sports. */
export function item(p: {
  brand: string;
  title: Text;
  description: Text;
  category: string;
  shape: Shape;
  values: Record<string, unknown>;
  rating?: [number, number];
  /** Colours to pick from; one fixed colour, for the picture, when the buyer has none to pick. */
  colours?: Colour[] | { only: Colour };
  price?: number;
  o?: SellExtra;
  photo?: string;
}): ProductSeed {
  const colours = p.colours ?? [];
  const fixed = "only" in colours ? colours.only : undefined;
  return {
    title: p.title,
    description: p.description,
    brand: p.brand,
    category: p.category,
    shape: p.shape,
    ...(fixed && { colour: fixed }),
    rating: p.rating ?? [0, 0],
    values: clean(p.values),
    photo: p.photo,
    offers: sell(fixed ? [undefined] : (colours as Colour[]), [[{}, p.price ?? 0]], p.o),
  };
}

export const s = (storage: "64gb" | "128gb" | "256gb" | "512gb" | "1tb"): Axes => ({ storage });

/** A product's own fields without its rating and offers, for a seed that keeps those as they are. */
export function spec(p: ProductSeed): Omit<ProductSeed, "rating" | "offers"> {
  const rest: Partial<ProductSeed> = { ...p };
  delete rest.rating;
  delete rest.offers;
  return rest as Omit<ProductSeed, "rating" | "offers">;
}
