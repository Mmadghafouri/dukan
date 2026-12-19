import mongoose from "mongoose";
import { connectDb } from "../lib/db.js";
import { env } from "../lib/env.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";
import { seedHome, seedPopularSearches } from "./home.js";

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
  console.log(
    "Seeded the Owner admin, 4 demo accounts, 4 stores, the demo catalog and the home page.",
  );
} finally {
  await mongoose.disconnect();
}
