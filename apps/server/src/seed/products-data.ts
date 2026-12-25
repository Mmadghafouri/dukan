import {
  aluminium,
  audio,
  cotton,
  fabric,
  fresh,
  glass,
  item,
  K,
  laptop,
  mesh,
  named,
  nylon,
  phone,
  plastic,
  polyester,
  silicone,
  spec,
  steel,
  used,
  type Axes,
  type ProductSeed,
} from "./builders.js";
import { same, t } from "./catalog-data.js";

export type { Axes, ProductSeed };

const x12: Axes = { storage: "256gb", colour: "graphite" };
const kite14: Axes = { memory: "16gb", storage: "512gb", colour: "space_grey" };

export const PRODUCTS: ProductSeed[] = [
  // Phones and tablets
  {
    ...spec(
      phone({
        brand: "Apple",
        name: "iPhone 16 Pro",
        screen: 6.3,
        hz: "1–120",
        chip: "A18 Pro",
        cam: 48,
        sim: "esim",
        weight: 199,
        photo: "iphone-16-pro",
      }),
    ),
    rating: [4.7, 2148, 12000],
    offers: [
      // The Product page frame.
      fresh("techhaus", 899, x12, { was: 999, stock: 4 }),
      fresh("dukan", 909, x12),
      fresh("mobilehub", 919, x12),
      used("secondlife", "good", 640, x12, {
        note: t(
          "Light marks on the frame, no scratches on the screen. Battery health 91%. Charger included, no original box.",
          "خط و خش جزئی روی قاب، صفحه بدون خش. سلامت باتری ۹۱٪. همراه شارژر، بدون جعبه اصلی.",
          "علامات خفيفة على الإطار، والشاشة بلا خدوش. صحة البطارية 91%. الشاحن مرفق، من دون العلبة الأصلية.",
          "نیشانەی کەم لەسەر چوارچێوەکەی، شاشەکەی بێ خەوشە. تەندروستی باتری ٩١٪. بارگاویکەری لەگەڵە، بێ سندوقی ڕەسەن.",
        ),
      }),
      used("mobilehub", "fair", 655, x12),
      // The frame sells this one from ReNew Store, which is not one of the demo stores.
      used("dukan", "like_new", 720, x12),
      fresh("techhaus", 899, { ...x12, colour: "silver" }, { was: 999 }),
      fresh("techhaus", 899, { ...x12, colour: "blue" }, { was: 999 }),
      // Sold out on purpose: the page must handle a variant with no stock.
      fresh("techhaus", 849, { ...x12, storage: "128gb" }, { stock: 0 }),
      fresh("techhaus", 1049, { ...x12, storage: "512gb" }),
      fresh("dukan", 1249, { ...x12, storage: "1tb" }, { stock: 3 }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Apple",
        name: "iPhone 16",
        screen: 6.1,
        chip: "A18",
        cam: 48,
        sim: "esim",
        weight: 170,
        photo: "iphone-16",
      }),
    ),
    rating: [4.6, 1530],
    offers: [
      fresh("mobilehub", 699, { storage: "128gb", colour: "silver" }, { stock: 12 }),
      fresh("dukan", 709, { storage: "128gb", colour: "silver" }),
      fresh("techhaus", 719, { storage: "128gb", colour: "silver" }),
      fresh("karimi", 729, { storage: "128gb", colour: "silver" }, { stock: 5 }),
      fresh("mobilehub", 759, { storage: "256gb", colour: "red" }, { was: 799 }),
      fresh("dukan", 769, { storage: "256gb", colour: "red" }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Apple",
        name: "iPhone 16 Pro Max",
        screen: 6.9,
        hz: "1–120",
        chip: "A18 Pro",
        cam: 48,
        sim: "esim",
        weight: 227,
        photo: "iphone-16-pro-max",
      }),
    ),
    rating: [4.8, 1207],
    offers: [
      fresh("techhaus", 1099, x12, { was: 1199, stock: 9 }),
      fresh("mobilehub", 1119, x12),
      fresh("dukan", 1129, x12),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Apple",
        name: "iPhone 15",
        screen: 6.1,
        chip: "A16 Bionic",
        cam: 48,
        sim: "esim",
        weight: 171,
        photo: "iphone-15",
      }),
    ),
    rating: [4.6, 3021],
    offers: [
      fresh("dukan", 549, { storage: "128gb", colour: "blue" }),
      used("secondlife", "like_new", 380, { storage: "128gb", colour: "blue" }),
      used("karimi", "like_new", 395, { storage: "128gb", colour: "blue" }, { stock: 2 }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Redmi Note 14 Pro Plus 5G",
        screen: 6.67,
        hz: "120",
        chip: "Snapdragon 7s Gen 3",
        cam: 200,
        battery: 5110,
        watts: 120,
        sim: "dual",
        weight: 205,
        photo: "redmi-note-14-pro-plus-5g",
      }),
    ),
    rating: [4.4, 655],
    offers: [
      fresh("techhaus", 449, { storage: "256gb", colour: "coral" }, { was: 499, stock: 6 }),
      fresh("mobilehub", 455, { storage: "256gb", colour: "coral" }),
      fresh("dukan", 465, { storage: "256gb", colour: "coral" }),
      fresh("karimi", 459, { storage: "256gb", colour: "coral" }, { stock: 3 }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Redmi Note 14",
        screen: 6.67,
        hz: "120",
        chip: "Helio G99-Ultra",
        cam: 108,
        battery: 5500,
        watts: 33,
        sim: "dual",
        weight: 196,
        photo: "redmi-note-14",
      }),
    ),
    rating: [4.3, 412],
    offers: [
      fresh("techhaus", 329, { storage: "128gb", colour: "sage" }, { was: 379, stock: 11 }),
      fresh("mobilehub", 339, { storage: "128gb", colour: "sage" }),
      fresh("karimi", 345, { storage: "128gb", colour: "sage" }, { stock: 7 }),
      fresh("mobilehub", 279, { storage: "64gb", colour: "lilac" }),
      used("secondlife", "good", 190, { storage: "64gb", colour: "lilac" }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Redmi 15C",
        screen: 6.9,
        chip: "Helio G81-Ultra",
        cam: 50,
        battery: 6000,
        watts: 33,
        sim: "dual",
        weight: 205,
        photo: "redmi-15c",
      }),
    ),
    rating: [4.1, 903],
    offers: [
      fresh("mobilehub", 259, { storage: "128gb", colour: "black" }),
      fresh("dukan", 269, { storage: "128gb", colour: "black" }),
      used("secondlife", "good", 160, { storage: "128gb", colour: "black" }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "POCO F7 Pro",
        screen: 6.67,
        hz: "120",
        chip: "Snapdragon 8 Gen 3",
        cam: 50,
        battery: 6000,
        watts: 90,
        sim: "dual",
        weight: 206,
        photo: "poco-f7-pro",
      }),
    ),
    rating: [4.2, 198],
    offers: [
      fresh("mobilehub", 619, { storage: "256gb", colour: "gold" }, { was: 689 }),
      fresh("dukan", 639, { storage: "256gb", colour: "gold" }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Xiaomi MIX Flip",
        category: "foldables",
        screen: 6.86,
        hz: "1–120",
        chip: "Snapdragon 8 Gen 3",
        cam: 50,
        battery: 4780,
        watts: 67,
        sim: "dual",
        weight: 192,
        photo: "xiaomi-mix-flip",
      }),
    ),
    rating: [4.5, 286],
    offers: [
      fresh("techhaus", 899, { storage: "512gb", colour: "black" }, { stock: 3 }),
      fresh("dukan", 919, { storage: "512gb", colour: "black" }),
      used("secondlife", "good", 720, { storage: "512gb", colour: "black" }),
      fresh("mobilehub", 799, { storage: "256gb", colour: "cream" }, { was: 899 }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Xiaomi Pad 7",
        category: "tablets",
        screen: 11.2,
        hz: "144",
        chip: "Snapdragon 7+ Gen 3",
        cam: 13,
        battery: 8850,
        watts: 45,
        weight: 500,
        photo: "xiaomi-pad-7",
      }),
    ),
    rating: [4.6, 733],
    offers: [
      fresh("mobilehub", 529, { storage: "128gb", colour: "graphite" }),
      fresh("dukan", 539, { storage: "128gb", colour: "graphite" }),
      used("secondlife", "fair", 389, { storage: "128gb", colour: "graphite" }),
    ],
  },
  // Laptops
  {
    ...spec(
      laptop({
        brand: "ASUS",
        name: "ASUS Zenbook A14",
        screen: 14,
        chip: "Snapdragon X Elite",
        hours: 29,
        ports: 2,
        kg: 0.98,
        photo: "asus-zenbook-a14",
      }),
    ),
    rating: [4.8, 1312],
    offers: [
      fresh("techhaus", 1149, kite14, { stock: 8 }),
      fresh("dukan", 1179, kite14),
      used("dukan", "like_new", 899, kite14),
      used("secondlife", "good", 820, kite14),
    ],
  },
  {
    ...spec(
      laptop({
        brand: "ASUS",
        name: "ASUS ProArt P16",
        screen: 16,
        chip: "AMD Ryzen AI 9 HX 370",
        ports: 2,
        kg: 1.85,
        photo: "asus-proart-p16",
      }),
    ),
    rating: [4.5, 174],
    offers: [
      fresh("dukan", 1399, { memory: "32gb", storage: "1tb", colour: "black" }, { was: 1499 }),
      fresh("techhaus", 1429, { memory: "32gb", storage: "1tb", colour: "black" }),
    ],
  },
  {
    ...spec(
      laptop({
        brand: "ASUS",
        name: "ASUS Zenbook S 14",
        screen: 14,
        chip: "Intel Core Ultra 7 258V",
        ports: 2,
        kg: 1.2,
        photo: "asus-zenbook-s14",
      }),
    ),
    rating: [4.2, 231],
    offers: [
      fresh("mobilehub", 749, { memory: "8gb", storage: "256gb", colour: "silver" }, { was: 829 }),
      fresh("dukan", 769, { memory: "8gb", storage: "256gb", colour: "silver" }),
    ],
  },
  // Audio
  {
    ...spec(
      audio({
        brand: "Marshall",
        name: "Marshall Monitor III A.N.C.",
        type: "over_ear",
        nc: true,
        hours: 70,
        connection: "both",
        weight: 275,
        photo: "marshall-monitor-iii",
      }),
    ),
    rating: [4.6, 964],
    offers: [
      fresh("techhaus", 249, { colour: "sand" }, { was: 299, stock: 20 }),
      fresh("dukan", 259, { colour: "sand" }),
      used("dukan", "like_new", 189, { colour: "sand" }),
      used("secondlife", "good", 154, { colour: "sand" }),
      fresh("dukan", 279, { colour: "midnight" }),
    ],
  },
  {
    ...spec(
      audio({
        brand: "Sonos",
        name: "Sonos Ace",
        type: "over_ear",
        nc: true,
        hours: 30,
        connection: "both",
        weight: 312,
        photo: "sonos-ace",
      }),
    ),
    rating: [4.8, 143],
    offers: [fresh("dukan", 289, { colour: "sage" })],
  },
  {
    ...spec(
      audio({
        brand: "Beats",
        name: "Beats Solo 4",
        type: "on_ear",
        nc: false,
        hours: 50,
        connection: "both",
        weight: 217,
        photo: "beats-solo-4",
      }),
    ),
    rating: [4.4, 118],
    offers: [
      fresh("dukan", 99, { colour: "yellow" }),
      fresh("mobilehub", 105, { colour: "yellow" }),
    ],
  },
  {
    ...spec(
      audio({
        brand: "Marshall",
        name: "Marshall Motif II A.N.C.",
        type: "in_ear",
        nc: true,
        hours: 6,
        connection: "bluetooth",
        photo: "marshall-motif-ii",
      }),
    ),
    rating: [4.5, 377],
    offers: [
      fresh("mobilehub", 199, { colour: "graphite" }),
      fresh("dukan", 209, { colour: "graphite" }),
    ],
  },
  {
    ...spec(
      audio({
        brand: "Beats",
        name: "Beats Solo Buds",
        type: "in_ear",
        nc: false,
        hours: 18,
        connection: "bluetooth",
        photo: "beats-solo-buds",
      }),
    ),
    rating: [4.2, 1045],
    offers: [
      fresh("dukan", 89, { colour: "white" }, { was: 119, stock: 20 }),
      fresh("mobilehub", 95, { colour: "white" }),
      used("secondlife", "good", 54, { colour: "white" }),
    ],
  },
  {
    ...spec(
      audio({
        brand: "Google",
        name: "Pixel Buds 2a",
        type: "in_ear",
        nc: true,
        hours: 7,
        connection: "bluetooth",
        photo: "pixel-buds-2a",
      }),
    ),
    rating: [4.4, 517],
    offers: [
      fresh("techhaus", 119, { colour: "midnight" }, { was: 139, stock: 25 }),
      fresh("karimi", 125, { colour: "midnight" }, { stock: 9 }),
    ],
  },
  // Wearables and accessories
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.watch, "Xiaomi Watch S4"),
        description: t(
          "A round smartwatch with a 1.43 inch AMOLED screen, over 150 sport modes and up to 15 days of battery.",
          "ساعت هوشمند گرد با صفحه AMOLED ۱٫۴۳ اینچی، بیش از ۱۵۰ حالت ورزشی و تا ۱۵ روز باتری.",
          "ساعة ذكية دائرية بشاشة AMOLED مقاس 1.43 بوصة وأكثر من 150 وضعًا رياضيًا وبطارية تدوم حتى 15 يومًا.",
          "کاتژمێرێکی زیرەکی خڕ بە شاشەی AMOLED ی ١.٤٣ ئینجی، زیاتر لە ١٥٠ دۆخی وەرزشی و تا ١٥ ڕۆژ باتری.",
        ),
        category: "smartwatches",
        shape: "watch",
        values: {
          material: aluminium,
          compatibleWith: "Android, iPhone",
          size: same("47 mm"),
          weight: 44,
        },
        photo: "xiaomi-watch-s4",
      }),
    ),
    rating: [4.4, 587],
    offers: [
      fresh("techhaus", 199, { colour: "midnight" }, { was: 239, stock: 15 }),
      fresh("dukan", 205, { colour: "midnight" }),
      fresh("karimi", 209, { colour: "midnight" }, { stock: 6 }),
      used("secondlife", "good", 129, { colour: "midnight" }),
      fresh("techhaus", 199, { colour: "red" }, { was: 239 }),
      fresh("techhaus", 199, { colour: "sage" }, { was: 239 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.watch, "Redmi Watch 5"),
        description: t(
          "A square watch with a 2.07 inch AMOLED screen, GPS and up to 24 days of battery.",
          "ساعت مربعی با صفحه AMOLED ۲٫۰۷ اینچی، GPS و تا ۲۴ روز باتری.",
          "ساعة مربعة بشاشة AMOLED مقاس 2.07 بوصة وGPS وبطارية تدوم حتى 24 يومًا.",
          "کاتژمێرێکی چوارگۆشە بە شاشەی AMOLED ی ٢.٠٧ ئینجی، GPS و تا ٢٤ ڕۆژ باتری.",
        ),
        category: "smartwatches",
        shape: "watch",
        values: {
          material: aluminium,
          compatibleWith: "Android, iPhone",
          size: same("2.07 in"),
          weight: 34,
        },
        photo: "redmi-watch-5",
      }),
    ),
    rating: [4.2, 164],
    offers: [
      fresh("dukan", 129, { colour: "gold" }),
      fresh("mobilehub", 135, { colour: "gold" }),
      fresh("karimi", 139, { colour: "gold" }, { stock: 4 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Fitbit",
        title: named(K.watch, "Fitbit Versa 4"),
        description: t(
          "A light fitness watch with built-in GPS, 40 exercise modes and 6 days of battery.",
          "ساعت تناسب اندام سبک با GPS داخلی، ۴۰ حالت تمرین و ۶ روز باتری.",
          "ساعة لياقة خفيفة مع GPS مدمج و40 وضعًا للتمارين وبطارية 6 أيام.",
          "کاتژمێرێکی سووکی لەشجوانی بە GPS ی ناوخۆیی، ٤٠ دۆخی ڕاهێنان و ٦ ڕۆژ باتری.",
        ),
        category: "smartwatches",
        shape: "watch",
        values: { material: aluminium, compatibleWith: "Android, iPhone", weight: 38 },
        photo: "fitbit-versa-4",
      }),
    ),
    rating: [4.3, 129],
    offers: [fresh("mobilehub", 149, { colour: "sage" })],
  },
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.band, "Xiaomi Smart Band 9"),
        description: t(
          "A slim band with an AMOLED screen, sleep and heart rate tracking and up to 21 days of battery.",
          "دستبند باریک با صفحه AMOLED، پایش خواب و ضربان قلب و تا ۲۱ روز باتری.",
          "سوار رفيع بشاشة AMOLED وتتبع للنوم ونبض القلب وبطارية تدوم حتى 21 يومًا.",
          "دەستبەندێکی باریک بە شاشەی AMOLED، چاودێری خەو و لێدانی دڵ و تا ٢١ ڕۆژ باتری.",
        ),
        category: "fitness-trackers",
        shape: "band",
        values: { material: silicone, compatibleWith: "Android, iPhone", weight: 16 },
        photo: "xiaomi-smart-band-9",
      }),
    ),
    rating: [4.2, 204],
    offers: [fresh("techhaus", 59, { colour: "sage" }, { stock: 30 })],
  },
  {
    ...spec(
      item({
        brand: "Apple",
        title: t(
          "Apple Watch Sport Loop, 46 mm",
          "بند Sport Loop اپل واچ، ۴۶ میلی‌متر",
          "سوار Sport Loop لساعة Apple Watch، 46 مم",
          "قایشی Sport Loop ی Apple Watch، ٤٦ ملم",
        ),
        description: t(
          "A soft, breathable nylon weave band that fastens with a hook-and-loop strap.",
          "بند نرم و تنفس‌پذیر از بافت نایلون که با چسب بسته می‌شود.",
          "سوار ناعم يسمح بالتهوية من النايلون المنسوج يُغلق بشريط لاصق.",
          "قایشێکی نەرم و هەوادار لە نایلۆنی چنراو کە بە چەسپ دادەخرێت.",
        ),
        category: "accessories",
        shape: "band",
        values: { material: nylon, compatibleWith: "Apple Watch", size: same("46 mm"), weight: 18 },
        photo: "apple-watch-sport-loop",
      }),
    ),
    rating: [4.3, 92],
    offers: [
      fresh("techhaus", 30, { colour: "space_grey" }, { stock: 40 }),
      fresh("dukan", 32, { colour: "space_grey" }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Apple",
        title: t(
          "Apple 240W USB-C Charge Cable (2 m)",
          "کابل شارژ USB-C اپل ۲۴۰ وات (۲ متر)",
          "كابل شحن USB-C من Apple بقوة 240 واط (2 م)",
          "کێبڵی بارگاویکردنی USB-C ی Apple ٢٤٠ وات (٢ م)",
        ),
        description: t(
          "A woven USB-C cable that charges at up to 240 W and syncs data.",
          "کابل بافته USB-C که تا ۲۴۰ وات شارژ می‌کند و داده منتقل می‌کند.",
          "كابل USB-C مضفور يشحن بقوة تصل إلى 240 واط ويزامن البيانات.",
          "کێبڵێکی چنراوی USB-C کە تا ٢٤٠ وات بارگاوی دەکاتەوە و داتا دەگوازێتەوە.",
        ),
        category: "accessories",
        shape: "charger",
        values: { material: fabric, compatibleWith: "USB-C", size: same("2 m"), weight: 60 },
        photo: "apple-240w-cable",
      }),
    ),
    rating: [4.6, 1880],
    offers: [fresh("techhaus", 29, { colour: "black" }, { stock: 60 })],
  },
  {
    ...spec(
      item({
        brand: "Apple",
        title: t(
          "iPhone 16 Pro Silicone Case with MagSafe",
          "قاب سیلیکونی آیفون 16 پرو با MagSafe",
          "غطاء سيليكون لهاتف iPhone 16 Pro مع MagSafe",
          "بەرگی سیلیکۆنی iPhone 16 Pro لەگەڵ MagSafe",
        ),
        description: t(
          "A soft-touch silicone case with a microfibre lining and built-in MagSafe magnets.",
          "قاب سیلیکونی نرم با آستر میکروفایبر و آهنرباهای MagSafe داخلی.",
          "غطاء سيليكون ناعم ببطانة من الألياف الدقيقة ومغناطيس MagSafe مدمج.",
          "بەرگێکی سیلیکۆنی نەرم بە ناوپۆشی مایکرۆفایبەر و موگناتیسی MagSafe.",
        ),
        category: "accessories",
        shape: "phone",
        values: {
          material: t("Silicone", "سیلیکون", "سيليكون", "سیلیکۆن"),
          compatibleWith: "iPhone 16 Pro",
          weight: 30,
        },
        photo: "iphone-16-pro-silicone-case",
      }),
    ),
    rating: [4.4, 312],
    offers: [fresh("mobilehub", 29, { colour: "brown" })],
  },
  // Home and kitchen
  {
    ...spec(
      item({
        brand: "Zwilling",
        title: t(
          "Zwilling Pro 7-pc Knife Block Set",
          "سرویس چاقو ۷ تکه زولینگ پرو با جای چاقو",
          "طقم سكاكين Zwilling Pro من 7 قطع مع حامل",
          "سێتی چەقۆی ٧ پارچەی Zwilling Pro لەگەڵ دانەر",
        ),
        description: t(
          "German steel knives, shears and a honing steel in an acacia block.",
          "چاقوهای استیل آلمانی، قیچی و مسن در جای چاقوی چوب اقاقیا.",
          "سكاكين من الفولاذ الألماني ومقص ومسن في حامل من خشب الأكاسيا.",
          "چەقۆی ستیلی ئەڵمانی، مقەست و تیژکەرەوە لە دانەرێکی داری ئەکاسیا.",
        ),
        category: "kitchen",
        shape: "box",
        values: { material: steel, weight: 3600 },
        photo: "zwilling-pro-7-pc-block",
      }),
    ),
    rating: [4.3, 209],
    offers: [
      fresh("dukan", 349, { colour: "camel" }, { was: 419 }),
      fresh("mobilehub", 359, { colour: "camel" }),
      fresh("dukan", 349, { colour: "black" }, { was: 419 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Miyabi",
        title: t(
          "Miyabi Kaizen II 8-inch Chef's Knife",
          "چاقوی سرآشپز ۸ اینچی میابی کایزن II",
          "سكين الطاهي Miyabi Kaizen II مقاس 8 بوصات",
          "چەقۆی چێشتلێنەری Miyabi Kaizen II ی ٨ ئینجی",
        ),
        description: t(
          "A Japanese chef's knife with a 65-layer Damascus blade and a very sharp edge.",
          "چاقوی سرآشپز ژاپنی با تیغه دمشقی ۶۵ لایه و لبه بسیار تیز.",
          "سكين طاهٍ ياباني بنصل دمشقي من 65 طبقة وحافة حادة جدًا.",
          "چەقۆی چێشتلێنەری ژاپۆنی بە دەمێکی دیمەشقی ٦٥ چین و لێوارێکی زۆر تیژ.",
        ),
        category: "kitchen",
        shape: "sleeve",
        values: { material: steel, size: same("20 cm"), weight: 210 },
        photo: "miyabi-kaizen-ii-chef",
      }),
    ),
    rating: [4.5, 96],
    offers: [fresh("dukan", 149, { colour: "brown" })],
  },
  {
    ...spec(
      item({
        brand: "Zwilling",
        title: t(
          "Zwilling Four Star Eco 7-pc Knife Block Set",
          "سرویس چاقو ۷ تکه زولینگ فوراستار اکو",
          "طقم سكاكين Zwilling Four Star Eco من 7 قطع",
          "سێتی چەقۆی ٧ پارچەی Zwilling Four Star Eco",
        ),
        description: t(
          "Classic Four Star knives with handles made from recycled plastic, in a natural wood block.",
          "چاقوهای کلاسیک فوراستار با دسته از پلاستیک بازیافتی، در جای چاقوی چوبی.",
          "سكاكين Four Star الكلاسيكية بمقابض من البلاستيك المعاد تدويره في حامل خشبي طبيعي.",
          "چەقۆی کلاسیکی Four Star بە دەسکی پلاستیکی دووبارە بەکارهاتوو، لە دانەرێکی داری سروشتی.",
        ),
        category: "kitchen",
        shape: "box",
        values: { material: steel, weight: 3200 },
        photo: "zwilling-four-star-eco-block",
      }),
    ),
    rating: [4.5, 141],
    offers: [fresh("dukan", 119)],
  },
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.bulb, "Xiaomi Smart LED Bulb, 2-pack"),
        description: t(
          "Two dimmable Wi-Fi bulbs with warm to cool white, controlled by app or voice.",
          "دو لامپ وای‌فای قابل تنظیم با نور سفید گرم تا سرد، با برنامه یا صدا.",
          "مصباحان بشبكة Wi-Fi قابلان للتعتيم بضوء أبيض من الدافئ إلى البارد، بالتطبيق أو بالصوت.",
          "دوو گڵۆپی Wi-Fi ی کەم و زیادکراو بە سپی گەرم تا فێنک، بە بەرنامە یان دەنگ.",
        ),
        category: "lighting",
        shape: "bulb",
        values: { compatibleWith: "E27, Wi-Fi", weight: 160 },
        photo: "xiaomi-smart-led-bulb",
      }),
    ),
    rating: [4.1, 318],
    offers: [fresh("mobilehub", 39, {}, { stock: 12 }), fresh("dukan", 42)],
  },
  {
    ...spec(
      item({
        brand: "Sonos",
        title: named(K.speaker, "Sonos Era 100"),
        description: t(
          "A compact smart speaker with stereo sound, Bluetooth and voice control.",
          "اسپیکر هوشمند جمع‌وجور با صدای استریو، بلوتوث و کنترل صوتی.",
          "مكبر صوت ذكي صغير بصوت ستيريو وبلوتوث وتحكم صوتي.",
          "بڵندگۆیەکی زیرەکی بچووک بە دەنگی ستیریۆ، بلوتوس و کۆنترۆڵی دەنگی.",
        ),
        category: "smart-home",
        shape: "speaker",
        values: { material: plastic, compatibleWith: "Wi-Fi, Bluetooth", weight: 2000 },
        photo: "sonos-era-100",
      }),
    ),
    rating: [4.5, 421],
    offers: [
      fresh("dukan", 129, { colour: "sage" }),
      fresh("karimi", 135, { colour: "sage" }, { stock: 0 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.speaker, "Xiaomi Sound Pocket"),
        description: t(
          "A small waterproof Bluetooth speaker with a strap and 10 hours of play.",
          "اسپیکر بلوتوثی کوچک و ضدآب با بند و ۱۰ ساعت پخش.",
          "مكبر صوت بلوتوث صغير مقاوم للماء مع حزام و10 ساعات تشغيل.",
          "بڵندگۆیەکی بلوتوسی بچووک و دژەئاو بە قایش و ١٠ کاتژمێر لێدان.",
        ),
        category: "smart-home",
        shape: "speaker",
        values: { material: fabric, compatibleWith: "Bluetooth", weight: 280 },
        photo: "xiaomi-sound-pocket",
      }),
    ),
    rating: [4.3, 187],
    offers: [
      fresh("dukan", 59, { colour: "silver" }),
      fresh("mobilehub", 62, { colour: "silver" }),
    ],
  },
  // Fashion
  {
    ...spec(
      item({
        brand: "Decathlon",
        title: t(
          "Forclaz Women's MT100 Hooded Down Jacket",
          "کاپشن پر کلاه‌دار زنانه Forclaz MT100",
          "جاكيت ريش نسائي بغطاء رأس Forclaz MT100",
          "چاکەتی پەڕی کڵاوداری ژنانەی Forclaz MT100",
        ),
        description: t(
          "A light, packable down jacket for hiking, warm down to −3 °C.",
          "کاپشن پر سبک و جمع‌شو برای کوهنوردی، گرم تا ۳− درجه.",
          "جاكيت ريش خفيف قابل للطي للمشي الجبلي، دافئ حتى −3 درجات.",
          "چاکەتێکی سووکی پەڕ کە دەپێچرێتەوە بۆ شاخەوانی، گەرم تا −٣ پلە.",
        ),
        category: "women",
        shape: "coat",
        values: { material: polyester, size: same("XS–XXL") },
        photo: "forclaz-women-down-jacket",
      }),
    ),
    rating: [4.4, 176],
    warranty: false,
    offers: [
      fresh("dukan", 39, { colour: "cream" }, { was: 49, stock: 19 }),
      fresh("dukan", 39, { colour: "midnight" }, { was: 49 }),
      fresh("dukan", 39, { colour: "sage" }, { was: 49 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Decathlon",
        title: t(
          "Kiprun 900 Trail Running Bag, 20 L",
          "کوله دویدن کوهستان Kiprun 900، ۲۰ لیتر",
          "حقيبة جري Kiprun 900 للمسارات، 20 لتر",
          "جانتای ڕاکردنی Kiprun 900 بۆ سروشت، ٢٠ لیتر",
        ),
        description: t(
          "A trail running vest pack with a 2 litre water bladder and pockets you reach on the run.",
          "کوله دویدن با کیسه آب ۲ لیتری و جیب‌هایی که در حال دویدن در دسترس است.",
          "حقيبة جري مع قربة ماء سعة 2 لتر وجيوب تصل إليها أثناء الجري.",
          "جانتای ڕاکردن بە کیسەی ئاوی ٢ لیتری و گیرفانێک کە لە کاتی ڕاکردندا دەستت پێی دەگات.",
        ),
        category: "running",
        shape: "bag",
        values: { material: polyester, size: same("20 L") },
        photo: "kiprun-900-trail-bag",
      }),
    ),
    rating: [4.5, 203],
    warranty: false,
    offers: [
      fresh("dukan", 69, { colour: "coral" }, { was: 89, stock: 6 }),
      fresh("dukan", 69, { colour: "black" }, { was: 89 }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Reebok",
        title: t(
          "Reebok Darius Acuff T-shirt",
          "تی‌شرت ریباک داریوس اکاف",
          "تيشيرت Reebok داريوس أكوف",
          "تیشێرتی Reebok داریۆس ئەکوف",
        ),
        description: t(
          "A soft cotton T-shirt with a bold chest logo.",
          "تی‌شرت پنبه‌ای نرم با لوگوی بزرگ روی سینه.",
          "تيشيرت قطني ناعم بشعار بارز على الصدر.",
          "تیشێرتێکی نەرمی لۆکە بە لۆگۆیەکی گەورە لەسەر سنگ.",
        ),
        category: "men",
        shape: "shirt",
        values: { material: cotton, size: same("S–XXL") },
        photo: "reebok-darius-acuff-tee",
      }),
    ),
    rating: [4.8, 265],
    warranty: false,
    offers: [fresh("dukan", 129, { colour: "camel" }, { was: 149 })],
  },
  {
    ...spec(
      item({
        brand: "JanSport",
        title: t(
          "JanSport Mini Break Backpack",
          "کوله‌پشتی کوچک جان‌اسپرت Mini Break",
          "حقيبة ظهر صغيرة JanSport Mini Break",
          "جانتای پشتی بچووکی JanSport Mini Break",
        ),
        description: t(
          "A small everyday backpack with a front pocket and padded straps.",
          "کوله‌پشتی کوچک روزانه با جیب جلو و بندهای نرم.",
          "حقيبة ظهر يومية صغيرة بجيب أمامي وأحزمة مبطنة.",
          "جانتای پشتی بچووکی ڕۆژانە بە گیرفانی پێشەوە و قایشی نەرم.",
        ),
        category: "bags",
        shape: "bag",
        values: { material: polyester, size: same("10 L") },
        photo: "jansport-mini-break",
      }),
    ),
    rating: [4.4, 98],
    warranty: false,
    offers: [fresh("dukan", 59, { colour: "coral" })],
  },
  {
    ...spec(
      item({
        brand: "Decathlon",
        title: t(
          "Forclaz Men's MT100 Hooded Down Jacket",
          "کاپشن پر کلاه‌دار مردانه Forclaz MT100",
          "جاكيت ريش رجالي بغطاء رأس Forclaz MT100",
          "چاکەتی پەڕی کڵاوداری پیاوانەی Forclaz MT100",
        ),
        description: t(
          "A light down jacket for hiking that packs small, warm down to −3 °C.",
          "کاپشن پر سبک برای کوهنوردی که کوچک جمع می‌شود، گرم تا ۳− درجه.",
          "جاكيت ريش خفيف للمشي الجبلي ينطوي صغيرًا، دافئ حتى −3 درجات.",
          "چاکەتێکی سووکی پەڕ بۆ شاخەوانی کە بچووک دەپێچرێتەوە، گەرم تا −٣ پلە.",
        ),
        category: "men",
        shape: "coat",
        values: { material: polyester, size: same("S–3XL") },
        photo: "forclaz-men-down-jacket",
      }),
    ),
    rating: [4.3, 342],
    warranty: false,
    offers: [fresh("dukan", 55, { colour: "blue" }), fresh("dukan", 55, { colour: "black" })],
  },
  {
    ...spec(
      item({
        brand: "Skechers",
        title: named(K.shoes, "Skechers Slip-ins GO WALK Workout Walker"),
        description: t(
          "A hands-free walking shoe you step into, with soft Ultra Go cushioning.",
          "کفش پیاده‌روی که بدون دست پوشیده می‌شود، با بالشتک نرم Ultra Go.",
          "حذاء مشي تلبسه من دون يدين، بتبطين Ultra Go الناعم.",
          "پێڵاوی ڕۆیشتن کە بێ دەست لەپێ دەکرێت، بە کوشنی نەرمی Ultra Go.",
        ),
        category: "shoes",
        shape: "shoe",
        values: { material: mesh, size: same("EU 39–47") },
        photo: "skechers-go-walk-workout-walker",
      }),
    ),
    rating: [4.5, 431],
    warranty: false,
    offers: [
      fresh("dukan", 79, { colour: "red" }, { was: 99 }),
      fresh("dukan", 79, { colour: "black" }, { was: 99 }),
      used("secondlife", "good", 45, { colour: "red" }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Decathlon",
        title: t(
          "Quechua Escape 500 Rolltop Backpack, 23 L",
          "کوله‌پشتی رول‌تاپ Quechua Escape 500، ۲۳ لیتر",
          "حقيبة ظهر Quechua Escape 500 بإغلاق ملفوف، 23 لتر",
          "جانتای پشتی Quechua Escape 500 ی سەرپێچراو، ٢٣ لیتر",
        ),
        description: t(
          "A roll-top backpack for city and trail with a laptop sleeve and side bottle pocket.",
          "کوله‌پشتی رول‌تاپ برای شهر و طبیعت با جای لپ‌تاپ و جیب کناری بطری.",
          "حقيبة ظهر بإغلاق ملفوف للمدينة والطبيعة مع جيب للحاسوب وجيب جانبي للقارورة.",
          "جانتای پشتی سەرپێچراو بۆ شار و سروشت بە شوێنی لاپتۆپ و گیرفانی لاتەنیشتی بوتڵ.",
        ),
        category: "bags",
        shape: "bag",
        values: { material: polyester, size: same("23 L") },
        photo: "quechua-escape-500-rolltop",
      }),
    ),
    rating: [4.6, 154],
    warranty: false,
    offers: [fresh("dukan", 89, { colour: "sand" }, { was: 99 })],
  },
  // Beauty
  {
    ...spec(
      item({
        brand: "The Ordinary",
        title: named(K.serum, "The Ordinary Hyaluronic Acid 2% + B5 with Ceramides"),
        description: t(
          "A water-light serum that hydrates and plumps the skin.",
          "سرمی سبک که پوست را آبرسان و پر می‌کند.",
          "سيروم خفيف كالماء يرطب البشرة ويمنحها امتلاءً.",
          "سیرەمێکی سووک وەک ئاو کە پێست شێدار و پڕ دەکات.",
        ),
        category: "skincare",
        shape: "bottle",
        values: { material: glass, size: same("30 ml"), weight: 90 },
        photo: "the-ordinary-hyaluronic-acid",
      }),
    ),
    rating: [4.7, 388],
    warranty: false,
    offers: [fresh("dukan", 24)],
  },
  {
    ...spec(
      item({
        brand: "The Ordinary",
        title: named(K.serum, "The Ordinary Multi-Peptide + Copper Peptides 1% Serum"),
        description: t(
          "A peptide serum that targets the visible signs of ageing.",
          "سرم پپتیدی برای نشانه‌های پیری پوست.",
          "سيروم بالببتيدات يستهدف علامات التقدم في السن الظاهرة.",
          "سیرەمێکی پێپتید بۆ نیشانەکانی پیربوونی پێست.",
        ),
        category: "skincare",
        shape: "bottle",
        values: { material: glass, size: same("30 ml"), weight: 90 },
        photo: "the-ordinary-copper-peptides",
      }),
    ),
    rating: [4.6, 271],
    warranty: false,
    offers: [fresh("dukan", 32)],
  },
  {
    ...spec(
      item({
        brand: "Diptyque",
        title: named(K.perfume, "Diptyque Discovery Set, 5 × 7.5 ml"),
        description: t(
          "Five eaux de toilette in travel sizes, to find your favourite Diptyque scent.",
          "پنج ادوتویلت در اندازه سفری، برای پیدا کردن عطر دلخواه دیپتیک.",
          "خمسة عطور أو دو تواليت بأحجام السفر لاكتشاف عطر Diptyque المفضل لديك.",
          "پێنج ئۆ دو تواڵێت بە قەبارەی گەشت، بۆ دۆزینەوەی بۆنی دڵخوازت لە Diptyque.",
        ),
        category: "fragrance",
        shape: "box",
        values: { material: glass, size: same("5 × 7.5 ml") },
        photo: "diptyque-discovery-set",
      }),
    ),
    rating: [4.5, 133],
    warranty: false,
    offers: [fresh("dukan", 45)],
  },
  // Sports
  {
    ...spec(
      item({
        brand: "Skechers",
        title: named(K.shoes, "Skechers Aero Burst"),
        description: t(
          "A light running shoe with responsive Hyper Burst foam.",
          "کفش دویدن سبک با فوم واکنش‌گرای Hyper Burst.",
          "حذاء جري خفيف برغوة Hyper Burst المتجاوبة.",
          "پێڵاوێکی سووکی ڕاکردن بە فۆمی کاردانەوەداری Hyper Burst.",
        ),
        category: "running",
        shape: "shoe",
        values: { material: mesh, size: same("EU 39–47") },
        photo: "skechers-aero-burst",
      }),
    ),
    rating: [4.8, 296],
    warranty: false,
    offers: [fresh("dukan", 89, { colour: "red" })],
  },
  {
    ...spec(
      item({
        brand: "Xiaomi",
        title: named(K.massager, "Xiaomi Massage Gun Mini"),
        description: t(
          "A pocket massage gun with three speeds and three heads, for sore muscles.",
          "ماساژور جیبی با سه سرعت و سه سر، برای عضلات خسته.",
          "جهاز تدليك بحجم الجيب بثلاث سرعات وثلاثة رؤوس للعضلات المتعبة.",
          "ماساژکەرێکی گیرفانی بە سێ خێرایی و سێ سەر، بۆ ماسولکەی ماندوو.",
        ),
        category: "fitness",
        shape: "charger",
        values: { material: aluminium, weight: 365 },
        photo: "xiaomi-massage-gun-mini",
      }),
    ),
    rating: [4.6, 224],
    warranty: false,
    offers: [fresh("dukan", 29, { colour: "sage" })],
  },
  // The New arrivals of the Home frame, newest last.
  {
    ...spec(
      laptop({
        brand: "ASUS",
        name: "ASUS Zenbook Duo (2024)",
        screen: 14,
        chip: "Intel Core Ultra 7 155H",
        ports: 2,
        kg: 1.65,
        photo: "asus-zenbook-duo",
      }),
    ),
    rating: [4.7, 408],
    offers: [
      fresh("dukan", 999, { memory: "8gb", storage: "256gb", colour: "blue" }),
      fresh("techhaus", 1009, { memory: "8gb", storage: "256gb", colour: "blue" }),
      used("secondlife", "good", 610, { memory: "8gb", storage: "256gb", colour: "blue" }),
    ],
  },
  {
    ...spec(
      phone({
        brand: "Xiaomi",
        name: "Xiaomi 15 Ultra",
        screen: 6.73,
        hz: "1–120",
        chip: "Snapdragon 8 Elite",
        cam: 50,
        battery: 5410,
        watts: 90,
        sim: "dual",
        weight: 226,
        photo: "xiaomi-15-ultra",
      }),
    ),
    rating: [4.9, 64],
    offers: [
      fresh("dukan", 999, { storage: "256gb", colour: "plum" }),
      fresh("mobilehub", 1019, { storage: "256gb", colour: "plum" }),
      fresh("techhaus", 1029, { storage: "256gb", colour: "plum" }),
    ],
  },
  {
    ...spec(
      audio({
        brand: "Beats",
        name: "Beats Studio Buds +",
        type: "in_ear",
        nc: true,
        hours: 9,
        connection: "bluetooth",
        photo: "beats-studio-buds-plus",
      }),
    ),
    rating: [4.8, 51],
    offers: [fresh("dukan", 299, { colour: "midnight" })],
  },
  {
    ...spec(
      item({
        brand: "Decathlon",
        title: t(
          "Forclaz Men's MT500 Hooded Down Puffer Jacket",
          "کاپشن پفی پر کلاه‌دار مردانه Forclaz MT500",
          "جاكيت منفوخ بالريش رجالي بغطاء رأس Forclaz MT500",
          "چاکەتی پفی پەڕی کڵاوداری پیاوانەی Forclaz MT500",
        ),
        description: t(
          "A warm hooded down jacket for cold hikes, warm down to −10 °C.",
          "کاپشن پر کلاه‌دار گرم برای کوهنوردی در سرما، گرم تا ۱۰− درجه.",
          "جاكيت ريش دافئ بغطاء رأس للمشي في البرد، دافئ حتى −10 درجات.",
          "چاکەتێکی گەرمی پەڕی کڵاودار بۆ شاخەوانی لە سەرمادا، گەرم تا −١٠ پلە.",
        ),
        category: "men",
        shape: "coat",
        values: { material: polyester, size: same("S–3XL") },
        photo: "forclaz-mt500-down-jacket",
      }),
    ),
    rating: [4.6, 87],
    warranty: false,
    offers: [
      fresh("dukan", 149, { colour: "midnight" }),
      fresh("dukan", 149, { colour: "gold" }),
      fresh("dukan", 149, { colour: "black" }),
      used("secondlife", "like_new", 89, { colour: "midnight" }),
    ],
  },
  {
    ...spec(
      item({
        brand: "Marshall",
        title: named(K.speaker, "Marshall Acton III"),
        description: t(
          "A home Bluetooth speaker with Marshall's classic look and room-filling sound.",
          "اسپیکر بلوتوثی خانگی با ظاهر کلاسیک مارشال و صدایی که اتاق را پر می‌کند.",
          "مكبر صوت بلوتوث منزلي بمظهر Marshall الكلاسيكي وصوت يملأ الغرفة.",
          "بڵندگۆیەکی بلوتوسی ماڵەوە بە شێوەی کلاسیکی Marshall و دەنگێک کە ژوورەکە پڕ دەکات.",
        ),
        category: "smart-home",
        shape: "speaker",
        values: { material: fabric, compatibleWith: "Bluetooth", weight: 2850 },
        photo: "marshall-acton-iii",
      }),
    ),
    rating: [4.6, 73],
    offers: [
      fresh("dukan", 249, { colour: "graphite" }),
      fresh("mobilehub", 255, { colour: "graphite" }),
    ],
  },
];
