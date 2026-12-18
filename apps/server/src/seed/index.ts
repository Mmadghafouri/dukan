import mongoose from "mongoose";
import { connectDb } from "../lib/db.js";
import { env } from "../lib/env.js";
import { seedAccounts } from "./accounts.js";
import { seedPlatformStore } from "./stores.js";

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
  await seedPlatformStore();
  console.log("Seeded the Owner admin, 4 demo accounts and the Dukan store.");
} finally {
  await mongoose.disconnect();
}
