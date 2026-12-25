import express, { Router, type Request } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { blobConfigured, putImage, sniffImage } from "../../lib/blob.js";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { uploadLimit } from "../../middleware/rate-limit.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Reads a raw image body (the file itself, sent with an image/* Content-Type). */
export const imageBody = express.raw({ type: "image/*", limit: MAX_IMAGE_BYTES });

/** Checks the uploaded bytes and stores them under `folder/`; returns the public URL. */
export async function storeImage(req: Request, folder: string) {
  const data = req.body as unknown;
  if (!Buffer.isBuffer(data) || data.length === 0) {
    throw new HttpError(400, "no_image", "Send the image as the request body with an image/* type");
  }
  const image = sniffImage(data);
  if (!image) throw new HttpError(415, "not_an_image", "Use a JPEG, PNG or WebP image");
  if (!blobConfigured()) throw new HttpError(503, "uploads_off", "Image uploads are not set up");
  return putImage(folder, data, image);
}

/** A picture the user uploaded first with POST /api/uploads. */
export const blobPhoto = z
  .url({ protocol: /^https$/, hostname: /\.public\.blob\.vercel-storage\.com$/ })
  .meta({ description: "A URL from POST /api/uploads" });

/** Refuses photos that are not the user's own uploads, so no one can point at another's pictures. */
export function checkOwnPhotos(userId: string, photos: string[]) {
  const mine = `/uploads/${userId}/`;
  if (photos.some((url) => !new URL(url).pathname.startsWith(mine))) {
    throw new HttpError(400, "invalid_input", "Some fields are not valid", {
      photos: "Upload the photos first",
    });
  }
}

export const uploadsRouter = Router();

uploadsRouter.post("/", requireAuth, uploadLimit, imageBody, async (req, res) => {
  res.status(201).json({ url: await storeImage(req, `uploads/${req.user!.id}`) });
});

export const imageRequest = {
  description: "The image file itself: JPEG, PNG or WebP, up to 5 MB",
  content: { "image/*": { schema: { type: "string" as const, format: "binary" } } },
};
export const imageErrors = {
  "400": errorResponse("No image in the body"),
  "401": errorResponse("Not signed in"),
  "413": errorResponse("The image is over 5 MB"),
  "415": errorResponse("Not a JPEG, PNG or WebP image"),
  "503": errorResponse("Image uploads are not set up"),
};

export const uploadsPaths: ZodOpenApiPathsObject = {
  "/api/uploads": {
    post: {
      summary: "Upload an image; returns its public URL",
      requestBody: imageRequest,
      responses: {
        "201": {
          description: "Stored",
          content: { "application/json": { schema: z.object({ url: z.url() }) } },
        },
        ...imageErrors,
      },
    },
  },
};
