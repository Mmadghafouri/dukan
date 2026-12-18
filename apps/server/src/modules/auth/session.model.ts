import { model, Schema } from "mongoose";

// One document per refresh token. A sign-in starts a family; each refresh adds a new token to
// it and marks the old one rotated. Presenting a rotated token again means it was stolen.
const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  family: { type: String, required: true, index: true },
  device: { type: String, default: "" },
  lastUsedAt: { type: Date, default: Date.now },
  rotatedAt: Date,
  // MongoDB deletes the document once this date passes (TTL index).
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const Session = model("Session", sessionSchema);
