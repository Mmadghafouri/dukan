import type { Request } from "express";
import type { Document } from "mongoose";
import { z } from "zod";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import type { Locale } from "../users/user.model.js";

/** Signed in, not blocked, and a Super-admin: every /api/admin route starts with this. */
export const requireAdmin = [requireAuth, requireRole("superadmin")];

/** The errors every admin route can answer, for the OpenAPI spec. */
export const adminErrors = {
  "401": errorResponse("Not signed in"),
  "403": errorResponse("Not a Super-admin, or the account is blocked"),
};

export const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not an id") });

type Target = { _id: unknown; isOwner?: boolean | null; isSeed?: boolean | null };

/**
 * Refuses (403 protected_account) an admin's action on the Owner admin or a seeded account. A
 * person may still act on their own account; what they may do to it is the route's rule.
 */
export function assertNotProtected(target: Target, req: Request) {
  if (String(target._id) === String(req.user!._id)) return;
  if (target.isOwner || target.isSeed) {
    throw new HttpError(
      403,
      "protected_account",
      "The Owner admin and the demo accounts cannot be changed by another admin",
    );
  }
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "rings" matches "Smart Rings": a search box's text as a case-blind regex. */
export const searchRegex = (q: string) => new RegExp(escapeRegex(q.trim()), "i");

export const PAGE_SIZE = 20;
export const pageQuery = z.coerce.number().int().min(1).default(1);

export type Text = Partial<Record<Locale, string | null>> & {
  source?: Locale | null;
  edited: Locale[];
};

/**
 * An admin's text in the language their panel is open in (PRD, Content language). In another
 * language than the source it is a hand fix, kept from later translations. As a new source text
 * it drops the other languages, except hand fixes, so saving translates them again.
 */
export function nextText(old: Text | undefined, locale: Locale, text: string): Text {
  if (!old?.[old.source ?? "en"]) return { [locale]: text, source: locale, edited: [] };
  if (old[locale] === text) return old;
  const source = old.source ?? "en";
  if (locale !== source) {
    return { ...old, [locale]: text, edited: [...new Set([...old.edited, locale])] };
  }
  const fixes = Object.fromEntries(old.edited.map((l) => [l, old[l]]));
  return { ...fixes, [locale]: text, source, edited: old.edited };
}

/** nextText at a path of a document; empty text clears it. */
export function writeText(doc: Document, path: string, locale: Locale, text: string) {
  const old = doc.get(path) as (Text & { toObject?: () => Text }) | undefined;
  doc.set(path, text ? nextText(old?.toObject?.() ?? old, locale, text) : undefined);
}
