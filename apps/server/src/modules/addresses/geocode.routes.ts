import { Router } from "express";
import { model, Schema } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { env } from "../../lib/env.js";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const GAP_MS = 1000; // Nominatim's usage policy: at most one request a second, from the whole site.
const CACHE_MS = 30 * 24 * 60 * 60 * 1000;

// The time the next Nominatim request may go out. In MongoDB, so every server instance shares it.
const slotSchema = new Schema({ _id: String, nextAt: { type: Number, required: true } });
const GeocodeSlot = model("GeocodeSlot", slotSchema);

const cacheSchema = new Schema({
  _id: String,
  results: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
export const GeocodeCache = model("GeocodeCache", cacheSchema);

/** Takes the one-a-second slot, or answers false when a request went out less than a second ago. */
async function takeSlot() {
  const now = Date.now();
  const taken = await GeocodeSlot.findOneAndUpdate(
    { _id: "nominatim", nextAt: { $lte: now } },
    { nextAt: now + GAP_MS },
  );
  if (taken) return true;
  try {
    await GeocodeSlot.create({ _id: "nominatim", nextAt: now + GAP_MS });
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return false; // The slot exists and is busy.
    throw err;
  }
}

const query = z.object({ q: z.string().trim().min(3).max(200) });
const place = z.object({
  label: z.string().meta({ description: "The full address, for the list" }),
  lat: z.number(),
  lng: z.number(),
  street: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
});
const geocodeResponse = z.object({ results: z.array(place) });
type Place = z.infer<typeof place>;

type NominatimPlace = {
  display_name: string;
  lat: string;
  lon: string;
  address?: Record<string, string>;
};

function toPlace({ display_name, lat, lon, address: a = {} }: NominatimPlace): Place {
  const street = [a.road, a.house_number].filter(Boolean).join(" ");
  const city = a.city ?? a.town ?? a.village;
  return {
    label: display_name,
    lat: Number(lat),
    lng: Number(lon),
    ...(street && { street }),
    ...(city && { city }),
    ...(a.country && { country: a.country }),
  };
}

export const geocodeRouter = Router();

geocodeRouter.get(
  "/",
  requireAuth,
  validate({ query }),
  rateLimit("geocode", [{ by: "ip", max: 60, windowMs: 15 * 60 * 1000 }]),
  async (req, res) => {
    const { q } = req.query as z.infer<typeof query>;
    const key = `${req.locale}:${q.toLowerCase().replace(/\s+/g, " ")}`;
    const cached = await GeocodeCache.findById(key).lean();
    if (cached) {
      res.json({ results: cached.results as Place[] });
      return;
    }
    if (!(await takeSlot())) {
      throw new HttpError(
        429,
        "busy",
        "Address search is busy. Try again in a second",
        undefined,
        1,
      );
    }

    const url = new URL(NOMINATIM);
    url.search = new URLSearchParams({
      q,
      format: "jsonv2",
      addressdetails: "1",
      limit: "5",
      "accept-language": req.locale,
    }).toString();
    let places: NominatimPlace[];
    try {
      // The policy asks for a User-Agent naming the app.
      const answer = await fetch(url, {
        headers: { "User-Agent": `Dukan (${env.APP_URL})` },
        signal: AbortSignal.timeout(5000),
      });
      if (!answer.ok) throw new Error(`Nominatim answered ${answer.status}`);
      places = (await answer.json()) as NominatimPlace[];
    } catch (err) {
      console.warn(`Address search failed: ${(err as Error).message}`);
      throw new HttpError(502, "geocode_failed", "Address search is not working. Try again later");
    }

    const body: z.infer<typeof geocodeResponse> = { results: places.map(toPlace) };
    await GeocodeCache.updateOne(
      { _id: key },
      { results: body.results, expiresAt: new Date(Date.now() + CACHE_MS) },
      { upsert: true },
    );
    res.json(body);
  },
);

export const geocodePaths: ZodOpenApiPathsObject = {
  "/api/geocode": {
    get: {
      summary: "Search for an address on OpenStreetMap (Nominatim)",
      description:
        "Answers repeated searches from a 30-day cache; new searches reach Nominatim at most once a second for the whole site.",
      requestParams: { query },
      responses: {
        "200": { description: "Up to 5 places", content: json(geocodeResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "429": errorResponse("Another search went out less than a second ago (busy), or too many"),
        "502": errorResponse("Nominatim did not answer"),
      },
    },
  },
};
