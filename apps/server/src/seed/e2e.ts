import mongoose from "mongoose";
import { connectDb } from "../lib/db.js";
import { env } from "../lib/env.js";
import { resetSaraForE2e } from "./e2e-reset.js";

// `pnpm --filter server e2e:reset`, run by the client's checkout end-to-end test before it starts.
if (env.NODE_ENV === "production" || !env.E2E_SARA_PASSWORD) {
  console.error("e2e:reset needs E2E_SARA_PASSWORD and never runs in production.");
  process.exit(1);
}

await connectDb(env.MONGODB_URI);
try {
  await resetSaraForE2e(env.E2E_SARA_PASSWORD);
  console.log("Sara is back to the checkout seed; her next order is SA-10482.");
} finally {
  await mongoose.disconnect();
}
