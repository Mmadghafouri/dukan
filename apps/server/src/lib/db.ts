import mongoose from "mongoose";

export async function connectDb(uri: string) {
  // Fail in 10 s instead of the default 30 s, so a wrong MONGODB_URI is reported quickly.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}

export function dbState(): "up" | "down" {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected ? "up" : "down";
}
