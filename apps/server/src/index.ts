import { createApp } from "./app.js";
import { connectDb } from "./lib/db.js";
import { env } from "./lib/env.js";
import { releaseExpired } from "./modules/checkout/reservation.js";

try {
  await connectDb(env.MONGODB_URI);
} catch (err) {
  console.error(`Could not connect to MongoDB: ${(err as Error).message}`);
  process.exit(1);
}

createApp().listen(env.PORT, () => {
  console.log(`server listening on http://localhost:${env.PORT}`);
});

// shortcut: a timer in this process puts back expired stock holds (also done before each new
// hold); move it to a QStash schedule with the other jobs in phase 6, for serverless hosting.
setInterval(() => void releaseExpired().catch(console.error), 60_000);
