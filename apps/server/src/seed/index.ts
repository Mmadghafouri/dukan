import mongoose from "mongoose";
import { connectDb } from "../lib/db.js";
import { env } from "../lib/env.js";
import { seedAccounts } from "./accounts.js";
import { seedActivity } from "./activity.js";
import { seedCatalog } from "./catalog.js";
import { seedCheckout } from "./checkout.js";
import { seedDiscounts } from "./discounts.js";
import { seedEngagement } from "./engagement.js";
import { seedHome, seedPopularSearches } from "./home.js";
import { seedKarimiSales } from "./karimi.js";
import { loadSettings } from "../modules/settings/settings.model.js";

const { OWNER_EMAIL, OWNER_PASSWORD, OWNER_NAME } = env;
if (!OWNER_EMAIL || !OWNER_PASSWORD) {
  console.error("Set OWNER_EMAIL and OWNER_PASSWORD in .env before seeding.");
  process.exit(1);
}

await connectDb(env.MONGODB_URI);
try {
  await mongoose.syncIndexes();
  await seedAccounts({
    name: OWNER_NAME || "Dukan Owner",
    email: OWNER_EMAIL,
    password: OWNER_PASSWORD,
  });
  await seedCatalog();
  await seedHome();
  await seedPopularSearches();
  await seedDiscounts();
  await seedCheckout();
  await seedEngagement();
  await seedKarimiSales();
  await seedActivity();
  // Created with its defaults once; an admin's changes are kept.
  await loadSettings();
  console.log(
    "Seeded the Owner admin, 18 demo accounts, 5 stores, the demo catalog, the home page, the discount codes, Sara's wallet, cart and addresses, the iPhone 16 Pro's reviews and questions, Karimi Tech's sales, 140 marketplace orders with their reviews and questions, and the settings.",
  );
} finally {
  await mongoose.disconnect();
}
