import type { ErrorRequestHandler, RequestHandler } from "express";

/** Every error the API sends: `{ error: { code, message, fields? } }`. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    /** Seconds, sent as the Retry-After header (429s). */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (req) => {
  throw new HttpError(404, "not_found", `No route for ${req.method} ${req.baseUrl}${req.path}`);
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    if (err.retryAfter) res.set("Retry-After", String(err.retryAfter));
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) },
    });
    return;
  }

  // express.json() raises these for a body that is not valid JSON or is too large.
  if (err?.type === "entity.parse.failed") {
    res
      .status(400)
      .json({ error: { code: "bad_json", message: "The request body is not valid JSON" } });
    return;
  }
  if (err?.type === "entity.too.large") {
    res
      .status(413)
      .json({ error: { code: "too_large", message: "The request body is too large" } });
    return;
  }

  // Unknown errors are logged here and never sent to the client, so no stack trace leaks.
  console.error(err);
  res.status(500).json({ error: { code: "internal", message: "Something went wrong" } });
};
