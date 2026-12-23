import type { FIELD_KINDS } from "../modules/catalog/product-type.model.js";

/** Text in the four languages. */
export const t = (en: string, fa: string, ar: string, ckb: string) => ({ en, fa, ar, ckb });
export type Text = ReturnType<typeof t>;

export const COLOURS = {
  graphite: { hex: "#2A2F3A", label: t("Graphite", "گرافیتی", "غرافيتي", "گرافیتی") },
  silver: { hex: "#C8CDD4", label: t("Silver", "نقره‌ای", "فضي", "زیوی") },
  blue: { hex: "#5878A8", label: t("Blue", "آبی", "أزرق", "شین") },
  coral: { hex: "#E07B67", label: t("Coral", "مرجانی", "مرجاني", "مەرجانی") },
  red: { hex: "#E5243B", label: t("Red", "قرمز", "أحمر", "سوور") },
  sage: { hex: "#7D9A84", label: t("Sage", "سبز", "أخضر", "سەوز") },
  lilac: { hex: "#9B8BC4", label: t("Lilac", "یاسی", "ليلكي", "مۆری کاڵ") },
  gold: { hex: "#C9A86A", label: t("Gold", "طلایی", "ذهبي", "زێڕین") },
  black: { hex: "#24252C", label: t("Black", "مشکی", "أسود", "ڕەش") },
  white: { hex: "#E2E2E2", label: t("White", "سفید", "أبيض", "سپی") },
  cream: { hex: "#E9DFD3", label: t("Cream", "کرم", "كريمي", "کرێمی") },
  plum: { hex: "#4A2F3A", label: t("Plum", "آلویی", "برقوقي", "ئاڵوویی") },
  space_grey: { hex: "#9AA6B2", label: t("Space grey", "خاکستری", "رمادي فلكي", "خۆڵەمێشی") },
  sand: { hex: "#C9B8A6", label: t("Sand", "شنی", "رملي", "لمی") },
  midnight: { hex: "#3B3550", label: t("Midnight", "سرمه‌ای تیره", "كحلي داكن", "شینی تۆخ") },
  yellow: { hex: "#FFB800", label: t("Yellow", "زرد", "أصفر", "زەرد") },
  brown: { hex: "#8A5A3C", label: t("Brown", "قهوه‌ای", "بني", "قاوەیی") },
  camel: { hex: "#B5442F", label: t("Camel", "شتری", "جملي", "وشتری") },
};
export type Colour = keyof typeof COLOURS;

/** Text that reads the same in every language, such as "44 mm". */
export const same = (text: string) => t(text, text, text, text);
/** The text with its digits as Persian, or as Arabic and Kurdish, write them. */
export const digits = (text: string | number, zero: "۰" | "٠") =>
  String(text).replace(/\d/g, (d) => String.fromCharCode(zero.charCodeAt(0) + Number(d)));
const size = (n: number, unit: "GB" | "TB" = "GB") => ({
  key: `${n}${unit.toLowerCase()}`,
  label: t(
    `${n} ${unit}`,
    `${digits(n, "۰")} ${unit === "GB" ? "گیگابایت" : "ترابایت"}`,
    `${digits(n, "٠")} ${unit === "GB" ? "غيغابايت" : "تيرابايت"}`,
    `${digits(n, "٠")} ${unit === "GB" ? "گیگابایت" : "تێرابایت"}`,
  ),
});
const colours = (...keys: Colour[]) => keys.map((key) => ({ key, label: COLOURS[key].label }));
const yesNo = [
  { key: "yes", label: t("Yes", "بله", "نعم", "بەڵێ") },
  { key: "no", label: t("No", "خیر", "لا", "نەخێر") },
];

const L = {
  colour: t("Colour", "رنگ", "اللون", "ڕەنگ"),
  storage: t("Storage", "حافظه داخلی", "سعة التخزين", "بیرگەی ناوەکی"),
  memory: t("Memory", "حافظه رم", "الذاكرة", "ڕام"),
  screen: t("Screen size", "اندازه صفحه", "حجم الشاشة", "قەبارەی شاشە"),
  chip: t("Chip", "تراشه", "المعالج", "چیپ"),
  weight: t("Weight", "وزن", "الوزن", "کێش"),
  batteryLife: t("Battery life", "عمر باتری", "عمر البطارية", "ماوەی باتری"),
};

type Field = {
  key: string;
  label: Text;
  kind: (typeof FIELD_KINDS)[number];
  unit?: string;
  choices?: { key: string; label: Text }[];
  required?: boolean;
  filter?: boolean;
  translated?: boolean;
  axis?: boolean;
};

// The fields, kinds and switches of the admin Product types frame. Colour and storage have more
// choices than the frame, because the products on the other frames come in more.
export const TYPES: { name: string; fields: Field[] }[] = [
  {
    name: "Phone",
    fields: [
      {
        key: "storage",
        label: L.storage,
        kind: "choice",
        choices: [size(64), size(128), size(256), size(512), size(1, "TB")],
        required: true,
        filter: true,
        axis: true,
      },
      {
        key: "colour",
        label: L.colour,
        kind: "choice",
        choices: colours(
          "graphite",
          "silver",
          "blue",
          "coral",
          "red",
          "sage",
          "lilac",
          "gold",
          "black",
          "cream",
          "plum",
        ),
        required: true,
        filter: true,
        translated: true,
        axis: true,
      },
      {
        key: "screenSize",
        label: L.screen,
        kind: "number",
        unit: "in",
        required: true,
        filter: true,
      },
      {
        key: "display",
        label: t("Display", "نمایشگر", "الشاشة", "شاشە"),
        kind: "text",
        translated: true,
      },
      { key: "chip", label: L.chip, kind: "text" },
      {
        key: "mainCamera",
        label: t("Main camera", "دوربین اصلی", "الكاميرا الرئيسية", "کامێرای سەرەکی"),
        kind: "number",
        unit: "MP",
      },
      {
        key: "battery",
        label: t("Battery", "باتری", "البطارية", "باتری"),
        kind: "number",
        unit: "mAh",
        filter: true,
      },
      {
        key: "charging",
        label: t("Charging", "شارژ", "الشحن", "بارگاویکردنەوە"),
        kind: "number",
        unit: "W",
      },
      {
        key: "sim",
        label: t("SIM", "سیم‌کارت", "شريحة SIM", "سیمکارت"),
        kind: "choice",
        choices: [
          { key: "single", label: t("Single", "تک سیم‌کارت", "شريحة واحدة", "یەک سیم") },
          { key: "dual", label: t("Dual", "دو سیم‌کارت", "شريحتان", "دوو سیم") },
          { key: "esim", label: same("eSIM") },
        ],
        filter: true,
        translated: true,
      },
      { key: "weight", label: L.weight, kind: "number", unit: "g" },
    ],
  },
  {
    name: "Laptop",
    fields: [
      {
        key: "memory",
        label: L.memory,
        kind: "choice",
        choices: [size(8), size(16), size(32)],
        required: true,
        filter: true,
        axis: true,
      },
      {
        key: "storage",
        label: L.storage,
        kind: "choice",
        choices: [size(256), size(512), size(1, "TB")],
        required: true,
        filter: true,
        axis: true,
      },
      {
        key: "screenSize",
        label: L.screen,
        kind: "number",
        unit: "in",
        required: true,
        filter: true,
      },
      { key: "chip", label: L.chip, kind: "text" },
      {
        key: "colour",
        label: L.colour,
        kind: "choice",
        choices: colours("silver", "space_grey", "blue", "black"),
        filter: true,
        translated: true,
        axis: true,
      },
      { key: "batteryLife", label: L.batteryLife, kind: "number", unit: "hours", filter: true },
      {
        key: "ports",
        label: t("Ports", "درگاه‌ها", "المنافذ", "دەرچەکان"),
        kind: "text",
        translated: true,
      },
      { key: "weight", label: L.weight, kind: "number", unit: "kg" },
    ],
  },
  {
    name: "Audio",
    fields: [
      {
        key: "type",
        label: t("Type", "نوع", "النوع", "جۆر"),
        kind: "choice",
        choices: [
          { key: "over_ear", label: t("Over-ear", "دورگوشی", "فوق الأذن", "سەر گوێ") },
          { key: "on_ear", label: t("On-ear", "روگوشی", "على الأذن", "لەسەر گوێ") },
          { key: "in_ear", label: t("In-ear", "توگوشی", "داخل الأذن", "ناو گوێ") },
        ],
        required: true,
        filter: true,
        translated: true,
      },
      {
        key: "noiseCancelling",
        label: t("Noise cancelling", "حذف نویز", "إلغاء الضوضاء", "لابردنی دەنگەدەنگ"),
        kind: "choice",
        choices: yesNo,
        filter: true,
        translated: true,
      },
      { key: "batteryLife", label: L.batteryLife, kind: "number", unit: "hours", filter: true },
      {
        key: "connection",
        label: t("Connection", "اتصال", "الاتصال", "پەیوەستبوون"),
        kind: "choice",
        choices: [
          { key: "bluetooth", label: t("Bluetooth", "بلوتوث", "بلوتوث", "بلوتوس") },
          { key: "wired", label: t("Wired", "سیمی", "سلكي", "وایەردار") },
          { key: "both", label: t("Both", "هر دو", "كلاهما", "هەردووکیان") },
        ],
        filter: true,
        translated: true,
      },
      {
        key: "colour",
        label: L.colour,
        kind: "choice",
        choices: colours("black", "white", "sand", "midnight", "yellow", "sage", "graphite"),
        filter: true,
        translated: true,
        axis: true,
      },
      { key: "weight", label: L.weight, kind: "number", unit: "g" },
    ],
  },
  {
    name: "General",
    fields: [
      {
        key: "colour",
        label: L.colour,
        kind: "choice",
        choices: colours(...(Object.keys(COLOURS) as Colour[])),
        filter: true,
        translated: true,
        axis: true,
      },
      {
        key: "material",
        label: t("Material", "جنس", "الخامة", "ماددە"),
        kind: "text",
        filter: true,
        translated: true,
      },
      {
        key: "compatibleWith",
        label: t("Compatible with", "سازگار با", "متوافق مع", "گونجاو لەگەڵ"),
        kind: "text",
      },
      {
        key: "size",
        label: t("Size", "اندازه", "المقاس", "قەبارە"),
        kind: "text",
        filter: true,
        translated: true,
      },
      { key: "weight", label: L.weight, kind: "number", unit: "g" },
    ],
  },
];

type CategorySeed = {
  slug: string;
  name: Text;
  /** A lucide icon name. */
  icon?: string;
  type?: string;
  children?: CategorySeed[];
};

// The seven departments of the PRD. The product type is General unless a category says otherwise.
export const CATEGORIES: CategorySeed[] = [
  {
    slug: "electronics",
    name: t("Electronics", "الکترونیک", "إلكترونيات", "ئەلیکترۆنی"),
    icon: "plug",
    children: [
      {
        slug: "phones",
        name: t("Phones", "گوشی موبایل", "هواتف", "مۆبایل"),
        icon: "smartphone",
        type: "Phone",
        children: [
          {
            slug: "smartphones",
            name: t("Smartphones", "گوشی هوشمند", "هواتف ذكية", "مۆبایلی زیرەک"),
            type: "Phone",
          },
          {
            slug: "foldables",
            name: t("Foldables", "گوشی تاشو", "هواتف قابلة للطي", "مۆبایلی چەماوە"),
            type: "Phone",
          },
        ],
      },
      {
        slug: "tablets",
        name: t("Tablets", "تبلت", "أجهزة لوحية", "تابلێت"),
        icon: "tablet",
        type: "Phone",
      },
      {
        slug: "laptops",
        name: t("Laptops", "لپ‌تاپ", "حواسيب محمولة", "لاپتۆپ"),
        icon: "laptop",
        type: "Laptop",
      },
      {
        slug: "audio",
        name: t("Audio", "صوتی", "صوتيات", "دەنگ"),
        icon: "headphones",
        type: "Audio",
        children: [
          {
            slug: "headphones",
            name: t("Headphones", "هدفون", "سماعات رأس", "هێدفۆن"),
            type: "Audio",
          },
          {
            slug: "earbuds",
            name: t("Earbuds", "هندزفری", "سماعات أذن", "ئێربەدز"),
            type: "Audio",
          },
        ],
      },
      {
        slug: "wearables",
        name: t("Wearables", "پوشیدنی", "أجهزة قابلة للارتداء", "پۆشراو"),
        icon: "watch",
        children: [
          {
            slug: "smartwatches",
            name: t("Smartwatches", "ساعت هوشمند", "ساعات ذكية", "کاتژمێری زیرەک"),
          },
          {
            slug: "fitness-trackers",
            name: t("Fitness trackers", "دستبند سلامتی", "أساور لياقة", "دەستبەندی وەرزشی"),
          },
        ],
      },
      {
        slug: "accessories",
        name: t("Accessories", "لوازم جانبی", "إكسسوارات", "پاشکۆ"),
        icon: "cable",
      },
    ],
  },
  {
    slug: "fashion",
    name: t("Fashion", "مد و پوشاک", "أزياء", "جلوبەرگ"),
    icon: "shirt",
    children: [
      { slug: "women", name: t("Women", "زنانه", "نسائي", "ئافرەتان") },
      { slug: "men", name: t("Men", "مردانه", "رجالي", "پیاوان") },
      { slug: "shoes", name: t("Shoes", "کفش", "أحذية", "پێڵاو") },
      { slug: "bags", name: t("Bags", "کیف", "حقائب", "جانتا") },
    ],
  },
  {
    slug: "home-and-kitchen",
    name: t("Home and kitchen", "خانه و آشپزخانه", "المنزل والمطبخ", "ماڵ و چێشتخانە"),
    icon: "house",
    children: [
      { slug: "kitchen", name: t("Kitchen", "آشپزخانه", "المطبخ", "چێشتخانە") },
      { slug: "lighting", name: t("Lighting", "روشنایی", "الإضاءة", "ڕووناکی") },
      { slug: "smart-home", name: t("Smart home", "خانه هوشمند", "المنزل الذكي", "ماڵی زیرەک") },
    ],
  },
  {
    slug: "beauty",
    name: t("Beauty", "زیبایی", "الجمال", "جوانی"),
    icon: "sparkles",
    children: [
      { slug: "skincare", name: t("Skincare", "مراقبت پوست", "العناية بالبشرة", "چاودێری پێست") },
      { slug: "fragrance", name: t("Fragrance", "عطر", "العطور", "بۆن") },
    ],
  },
  {
    slug: "sports",
    name: t("Sports", "ورزش", "رياضة", "وەرزش"),
    icon: "dumbbell",
    children: [
      { slug: "running", name: t("Running", "دویدن", "الجري", "ڕاکردن") },
      { slug: "fitness", name: t("Fitness", "تناسب اندام", "اللياقة", "لەشجوانی") },
    ],
  },
  {
    slug: "books",
    name: t("Books", "کتاب", "كتب", "کتێب"),
    icon: "book-open",
    children: [
      { slug: "fiction", name: t("Fiction", "داستان", "روايات", "چیرۆک") },
      { slug: "learning", name: t("Learning", "آموزش", "تعليم", "فێربوون") },
    ],
  },
  {
    slug: "toys-and-kids",
    name: t("Toys and kids", "اسباب‌بازی و کودک", "ألعاب وأطفال", "یاری و منداڵان"),
    icon: "blocks",
    children: [
      { slug: "toys", name: t("Toys", "اسباب‌بازی", "ألعاب", "یاری") },
      { slug: "baby", name: t("Baby", "نوزاد", "رضّع", "کۆرپە") },
    ],
  },
];

export type StoreSeed = {
  name: string;
  owner?: string;
  city: string;
  description: ReturnType<typeof t>;
  startedAt: Date;
  rating: number;
  ratingCount: number;
  happyPercent: number;
  /** Percent of ratings with one to five stars; made from the rating when left out. */
  starShares?: number[];
  cancelPercent: number;
  soldCount: number;
  replyHours: number;
  handlingDays: number;
};

export const STORES = {
  techhaus: {
    name: "TechHaus",
    owner: "techhaus@example.com",
    city: "Erbil",
    description: t(
      "A family electronics shop in Erbil that moved online in 2023. We sell new phones, laptops, audio and wearables from the official importers, test every item before it ships, and answer questions in English, Kurdish and Arabic.",
      "یک فروشگاه خانوادگی لوازم الکترونیکی در اربیل که از سال ۲۰۲۳ آنلاین شد. گوشی، لپ‌تاپ، لوازم صوتی و پوشیدنی نو را از واردکنندگان رسمی می‌فروشیم، هر کالا را پیش از ارسال آزمایش می‌کنیم و به انگلیسی، کردی و عربی پاسخ می‌دهیم.",
      "متجر إلكترونيات عائلي في أربيل انتقل إلى البيع عبر الإنترنت عام ٢٠٢٣. نبيع هواتف وحواسيب محمولة وصوتيات وأجهزة قابلة للارتداء جديدة من المستوردين الرسميين، ونختبر كل منتج قبل شحنه، ونجيب بالإنجليزية والكردية والعربية.",
      "فرۆشگایەکی خێزانی ئەلیکترۆنییە لە هەولێر کە لە ٢٠٢٣ هاتە سەر ئینتەرنێت. مۆبایل و لاپتۆپ و دەنگ و پۆشراوی نوێ لە هاوردەکارە فەرمییەکانەوە دەفرۆشین، هەر کاڵایەک پێش ناردن تاقی دەکەینەوە و بە ئینگلیزی و کوردی و عەرەبی وەڵام دەدەینەوە.",
    ),
    startedAt: new Date("2023-03-01"),
    rating: 4.8,
    ratingCount: 2316,
    happyPercent: 96,
    // The storefront Reviews tab: 84% five stars down to 1% one star (A v2 · Seller storefront).
    starShares: [1, 1, 3, 11, 84],
    cancelPercent: 0.4,
    soldCount: 1940,
    replyHours: 2,
    handlingDays: 1,
  },
  secondlife: {
    name: "SecondLife",
    owner: "secondlife@example.com",
    city: "Sulaymaniyah",
    description: t(
      "Used electronics from Sulaymaniyah. Every item is tested, cleaned and graded, with its own photos and a note about its marks, so you know what arrives.",
      "لوازم الکترونیکی دست‌دوم از سلیمانیه. هر کالا آزمایش، تمیز و درجه‌بندی می‌شود و عکس‌های خودش و توضیح خط و خش‌ها را دارد تا بدانید چه چیزی به دستتان می‌رسد.",
      "إلكترونيات مستعملة من السليمانية. كل منتج نختبره وننظفه ونحدد درجته، مع صوره الخاصة وملاحظة عن آثار الاستخدام، لتعرف ما سيصلك.",
      "ئەلیکترۆنی بەکارهاتوو لە سلێمانییەوە. هەر کاڵایەک تاقی دەکرێتەوە، پاک دەکرێتەوە و پلەی بۆ دادەنرێت، لەگەڵ وێنەی خۆی و تێبینییەک لەسەر نیشانەکانی، تا بزانیت چیت پێ دەگات.",
    ),
    startedAt: new Date("2023-09-01"),
    rating: 4.4,
    ratingCount: 842,
    happyPercent: 91,
    cancelPercent: 1.2,
    soldCount: 690,
    replyHours: 5,
    handlingDays: 2,
  },
  mobilehub: {
    name: "Mobile Hub",
    owner: "mobilehub@example.com",
    city: "Duhok",
    description: t(
      "A phone shop in Duhok with new and used phones and the accessories that go with them.",
      "یک فروشگاه موبایل در دهوک با گوشی‌های نو و دست‌دوم و لوازم جانبی آن‌ها.",
      "متجر هواتف في دهوك يبيع هواتف جديدة ومستعملة وإكسسواراتها.",
      "فرۆشگایەکی مۆبایلە لە دهۆک، مۆبایلی نوێ و بەکارهاتوو و پاشکۆکانیان دەفرۆشێت.",
    ),
    startedAt: new Date("2024-02-01"),
    rating: 4.6,
    ratingCount: 1127,
    happyPercent: 94,
    cancelPercent: 0.7,
    soldCount: 905,
    replyHours: 3,
    handlingDays: 1,
  },
  // Sara Karimi's store, the seller panel's demo (A v2 · Seller dashboard).
  karimi: {
    name: "Karimi Tech",
    owner: "sara.karimi@example.com",
    city: "Erbil",
    description: t(
      "A small Erbil shop for phones, audio and smart home, new and lightly used. Every order is checked and packed the same day.",
      "یک فروشگاه کوچک در اربیل برای گوشی، لوازم صوتی و خانه هوشمند، نو و کم‌کارکرد. هر سفارش همان روز بررسی و بسته‌بندی می‌شود.",
      "متجر صغير في أربيل للهواتف والصوتيات والمنزل الذكي، جديدة ومستعملة قليلًا. نفحص كل طلب ونغلّفه في اليوم نفسه.",
      "فرۆشگایەکی بچووکی هەولێرە بۆ مۆبایل و دەنگ و ماڵی زیرەک، نوێ و کەم بەکارهاتوو. هەموو داواکارییەک هەمان ڕۆژ پشکنین و پێچانەوەی بۆ دەکرێت.",
    ),
    startedAt: new Date("2025-06-01"),
    rating: 4.8,
    ratingCount: 126,
    happyPercent: 96,
    cancelPercent: 0.8,
    soldCount: 214,
    replyHours: 3,
    handlingDays: 1,
  },
  dukan: {
    name: "Dukan",
    owner: undefined,
    city: "Erbil",
    description: t(
      "The marketplace’s own store. It sells across every department and ships from Erbil.",
      "فروشگاه خود بازار. در همه بخش‌ها کالا دارد و از اربیل ارسال می‌کند.",
      "متجر السوق نفسه. يبيع في كل الأقسام ويشحن من أربيل.",
      "فرۆشگای خودی بازاڕەکە. لە هەموو بەشەکاندا دەفرۆشێت و لە هەولێرەوە دەنێرێت.",
    ),
    startedAt: new Date("2023-01-01"),
    rating: 4.9,
    ratingCount: 5204,
    happyPercent: 98,
    cancelPercent: 0.2,
    soldCount: 4120,
    replyHours: 1,
    handlingDays: 1,
  },
} satisfies Record<string, StoreSeed>;
export type StoreKey = keyof typeof STORES;

export const GRADE_NOTES = {
  like_new: t(
    "Looks new, with no visible marks. Tested and cleaned.",
    "مثل نو و بدون خط و خش. آزمایش و تمیز شده.",
    "يبدو جديدًا بلا علامات ظاهرة. تم اختباره وتنظيفه.",
    "وەک نوێ وایە و هیچ نیشانەیەکی دیار نییە. تاقیکراوەتەوە و پاککراوەتەوە.",
  ),
  good: t(
    "Light signs of use that do not affect how it works. Tested and cleaned.",
    "آثار جزئی استفاده که روی کارکرد اثری ندارد. آزمایش و تمیز شده.",
    "آثار استخدام خفيفة لا تؤثر في الأداء. تم اختباره وتنظيفه.",
    "نیشانەی کەمی بەکارهێنانی هەیە کە کار ناکاتە سەر کارکردنی. تاقیکراوەتەوە و پاککراوەتەوە.",
  ),
  fair: t(
    "Clear marks on the outside, works as it should. Tested and cleaned.",
    "خط و خش مشخص روی بدنه، کارکرد سالم. آزمایش و تمیز شده.",
    "علامات واضحة على الهيكل ويعمل كما ينبغي. تم اختباره وتنظيفه.",
    "نیشانەی دیار لەسەر ڕووکارەکەی هەیە، بە باشی کار دەکات. تاقیکراوەتەوە و پاککراوەتەوە.",
  ),
};
