import type { RequestHandler } from "express";
import type { z } from "zod";
import { HttpError } from "./errors.js";

type Schemas = { body?: z.ZodType; query?: z.ZodType; params?: z.ZodType };

/**
 * Checks the request against zod schemas and replaces each part with its parsed value.
 * Problems become one 400 with `fields`, keyed by path ("email", "query.page", "params.id").
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const fields: Record<string, string> = {};

    for (const part of ["body", "query", "params"] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (result.success) {
        // Express 5 makes req.query a getter, so each part is redefined rather than assigned.
        Object.defineProperty(req, part, {
          value: result.data,
          writable: true,
          configurable: true,
        });
        continue;
      }
      for (const issue of result.error.issues) {
        const path =
          [...(part === "body" ? [] : [part]), ...issue.path.map(String)].join(".") || part;
        fields[path] ??= issue.message;
      }
    }

    if (Object.keys(fields).length > 0) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", fields);
    }
    next();
  };
}
