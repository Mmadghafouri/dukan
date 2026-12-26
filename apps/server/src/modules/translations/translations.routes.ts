import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { env } from "../../lib/env.js";
import { errorResponse } from "../../lib/openapi.js";
import { translateDetect, writtenIn } from "../../lib/translate.js";
import { HttpError } from "../../middleware/errors.js";
import { translateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Answer, Question } from "../questions/question.model.js";
import { Review } from "../reviews/review.model.js";
import { LOCALES } from "../users/user.model.js";

const KINDS = ["review", "question", "answer"] as const;

const translateBody = z.object({
  kind: z.enum(KINDS).meta({ description: "An answer also covers a reply to an answer" }),
  id: z.string().regex(/^[0-9a-f]{24}$/, "Not an id"),
});
const translation = z
  .object({
    title: z.string().optional().meta({ description: "Reviews only" }),
    text: z.string(),
    pros: z.array(z.string()).optional().meta({ description: "Reviews only" }),
    cons: z.array(z.string()).optional().meta({ description: "Reviews only" }),
    from: z
      .enum(LOCALES)
      .nullable()
      .meta({ description: "The language it was written in; null when not one the site offers" }),
  })
  .meta({ id: "Translation" });
type Translation = z.infer<typeof translation>;

// What a review sends DeepL, flattened, and back: title, text, then each pro and con
type ReviewText = { title: string; text: string; pros: string[]; cons: string[] };
const flatten = (r: ReviewText) => [r.title, r.text, ...r.pros, ...r.cons];
function unflatten(r: ReviewText, texts: string[]): ReviewText {
  const pros = texts.slice(2, 2 + r.pros.length);
  return { title: texts[0]!, text: texts[1]!, pros, cons: texts.slice(2 + pros.length) };
}

export const translationsRouter = Router();

translationsRouter.post(
  "/",
  validate({ body: translateBody }),
  translateLimit,
  async (req, res) => {
    const { kind, id } = req.body as z.infer<typeof translateBody>;
    const to = req.locale;
    const model = kind === "review" ? Review : kind === "question" ? Question : Answer;
    // Each model is read with its own type; only what is translated is loaded
    const doc = (await (model as typeof Question)
      .findOne(
        { _id: id, hidden: false },
        { text: 1, title: 1, pros: 1, cons: 1, lang: 1, [`translations.${to}`]: 1 },
      )
      .lean()) as
      | (Partial<ReviewText> & {
          text: string;
          lang?: string | null;
          translations?: Record<string, unknown>;
        })
      | null;
    if (!doc) throw new HttpError(404, "not_found", `No such ${kind}`);

    const original: ReviewText = {
      title: doc.title ?? "",
      text: doc.text,
      pros: doc.pros ?? [],
      cons: doc.cons ?? [],
    };
    const answer = (from: Translation["from"], t: ReviewText): Translation =>
      kind === "review" ? { ...t, from } : { text: t.text, from };

    const lang = writtenIn(doc.lang, doc.text);
    // Pressed again, by anyone: the saved copy, without asking DeepL
    const saved = doc.translations?.[to];
    if (saved) {
      const t =
        typeof saved === "string"
          ? { ...original, text: saved }
          : { ...original, ...(saved as ReviewText) };
      return res.json(answer(lang ?? null, t));
    }
    if (lang === to) return res.json(answer(lang, original));
    if (!env.DEEPL_API_KEY) throw new HttpError(503, "translate_off", "Translation is not set up");

    let result;
    try {
      result = await translateDetect(kind === "review" ? flatten(original) : [doc.text], to);
    } catch (error) {
      console.warn(`[translate] ${kind} ${id} to ${to} failed`, error);
      throw new HttpError(502, "translate_failed", "Could not translate right now");
    }
    const translated =
      kind === "review"
        ? unflatten(original, result.texts)
        : { ...original, text: result.texts[0]! };
    await (model as typeof Question).updateOne(
      { _id: id },
      {
        $set: {
          [`translations.${to}`]: kind === "review" ? translated : translated.text,
          // Older texts learn their language from DeepL
          ...(!doc.lang && result.from && { lang: result.from }),
        },
      },
    );
    res.json(answer(result.from, translated));
  },
);

export const translationsPaths: ZodOpenApiPathsObject = {
  "/api/translations": {
    post: {
      summary: "Translate a review, question or answer into the request's language",
      description:
        "The Translate link under what buyers write. The language comes from Accept-Language. Each translation is saved, so a text goes to DeepL once per language; editing a review clears its translations. A text already in that language comes back as it is.",
      requestBody: { content: json(translateBody) },
      responses: {
        "200": { description: "The translated text", content: json(translation) },
        "400": errorResponse("Invalid input"),
        "404": errorResponse("No such review, question or answer, or it is hidden (not_found)"),
        "429": errorResponse("Too many translations in a short time (rate_limited)"),
        "502": errorResponse("DeepL failed (translate_failed)"),
        "503": errorResponse("No DeepL key is set (translate_off)"),
      },
    },
  },
};
