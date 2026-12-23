import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { json } from "../auth/auth.routes.js";
import { loadSettings } from "./settings.model.js";

const publicSettings = z.object({
  commissionPercent: z.number(),
  shippingFeeCents: z.int().meta({ description: "Per package" }),
  freeShippingFromCents: z
    .int()
    .meta({ description: "A package's item total, before any discount, that ships free" }),
  autoProcessing: z.boolean().meta({ description: "Waiting items move on their own" }),
  autoProcessingSeconds: z.int().meta({ description: "Seconds between steps" }),
});

export const settingsRouter = Router();

settingsRouter.get("/public", async (_req, res) => {
  const s = await loadSettings();
  const body: z.infer<typeof publicSettings> = {
    commissionPercent: s.commissionPercent,
    shippingFeeCents: s.shippingFeeCents,
    freeShippingFromCents: s.freeShippingFromCents,
    autoProcessing: s.autoProcessing,
    autoProcessingSeconds: s.autoProcessingSeconds,
  };
  res.json(body);
});

export const settingsPaths: ZodOpenApiPathsObject = {
  "/api/settings/public": {
    get: {
      summary: "The settings anyone may see: commission, shipping and auto-processing",
      responses: { "200": { description: "The settings", content: json(publicSettings) } },
    },
  },
};
