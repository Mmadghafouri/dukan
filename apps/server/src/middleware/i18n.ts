import type { RequestHandler } from "express";
import { LOCALES, type Locale } from "../modules/users/user.model.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by readLocale on every request. */
      locale: Locale;
    }
  }
}

/** Reads the language of the page that made the request from Accept-Language; English otherwise. */
export const readLocale: RequestHandler = (req, res, next) => {
  req.locale = (req.acceptsLanguages(...LOCALES) || "en") as Locale;
  res.vary("Accept-Language");
  next();
};
