// Vercel's entry. Without it Vercel picks src/app.ts (it imports express), which only builds the
// app; this runs src/index.ts, which connects to the database and listens.
import "express";
import "./src/index.js";
