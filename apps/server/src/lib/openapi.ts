import { z } from "zod";
import { createDocument, type ZodOpenApiPathsObject } from "zod-openapi";

/** The body of every error response (see middleware/errors.ts). */
export const errorBody = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      fields: z.record(z.string(), z.string()).optional(),
    }),
  })
  .meta({ id: "Error" });

/** A response documented with the shared error body. */
export const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: errorBody } },
});

/** Builds the spec served at /api/openapi.json from the routes' own zod schemas. */
export function buildSpec(paths: ZodOpenApiPathsObject) {
  return createDocument({
    openapi: "3.1.0",
    info: { title: "Store App API", version: "0.1.0" },
    paths,
    components: { schemas: { Error: errorBody } },
  });
}
