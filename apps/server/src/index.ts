import { createApp } from "./app.js";
import { connectDb } from "./lib/db.js";
import { env } from "./lib/env.js";

try {
  await connectDb(env.MONGODB_URI);
} catch (err) {
  console.error(`Could not connect to MongoDB: ${(err as Error).message}`);
  process.exit(1);
}

createApp().listen(env.PORT, () => {
  console.log(`server listening on http://localhost:${env.PORT}`);
});
