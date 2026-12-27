import mongoose from "mongoose";

const ATTEMPTS = 3;

/** Connects, trying again because Atlas sometimes drops the first connection. */
export async function connectDb(uri: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      // Fail in 10 s instead of the default 30 s, so a wrong MONGODB_URI is reported quickly.
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10_000,
        // Vercel runs many short-lived copies of the server; keep each one's share of Atlas M0's
        // 500 connections small, and close the ones it stops using.
        maxPoolSize: 5,
        maxIdleTimeMS: 60_000,
      });
      return;
    } catch (err) {
      if (attempt === ATTEMPTS) throw err;
      console.warn(`MongoDB attempt ${attempt} of ${ATTEMPTS} failed: ${(err as Error).message}`);
    }
  }
}

export function dbState(): "up" | "down" {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected ? "up" : "down";
}
