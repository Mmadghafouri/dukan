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
});

export const settingsRouter = Router();

settingsRouter.get("/public", async (_req, res) => {
  const { commissionPercent, shippingFeeCents, freeShippingFromCents } = await loadSettings();
  const body: z.infer<typeof publicSettings> = {
    commissionPercent,
    shippingFeeCents,
    freeShippingFromCents,
  };
  res.json(body);
});

export const settingsPaths: ZodOpenApiPathsObject = {
  "/api/settings/public": {
    get: {
      summary: "The settings anyone may see: commission and shipping",
      responses: { "200": { description: "The settings", content: json(publicSettings) } },
    },
  },
};
