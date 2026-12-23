"use client";

import { ImagePlus, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { LineImage, useConditionLabel } from "@/modules/cart/line-parts";
import { MAX_PHOTO_BYTES, uploadPhoto } from "@/modules/orders/use-orders";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/ui/dialog";
import { ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Sheet, SheetContent } from "@/ui/sheet";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";
import { type Review, type ToReviewLine, useChangeReview, useWriteReview } from "./use-reviews";

const MAX_PHOTOS = 5;
const MIN_TEXT = 20;
const WORDS = ["pick", "poor", "fair", "good", "veryGood", "excellent"] as const;

const message = (err: unknown) =>
  (err as { error?: { message?: string } } | undefined)?.error?.message;
/** "Battery, camera" becomes two pros. */
const listOf = (text: string) =>
  text
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

/**
 * Write a review of one delivered order line (A v2 · My reviews, M-Reviews): a modal on desktop
 * and a bottom sheet on mobile (owner, 23 Dec 2026). Opened from the product page and an order;
 * My reviews also opens it with `review` to change a published one.
 */
export function ReviewForm({
  line,
  review,
  onClose,
}: {
  line: ToReviewLine | null;
  review?: Review | null;
  onClose: () => void;
}) {
  const t = useTranslations("Engage");
  const mobile = useMediaQuery("(max-width: 47.99rem)");
  const open = line !== null || !!review;
  const onOpenChange = (next: boolean) => next || onClose();
  const title = t(review ? "editReview" : "writeReview");
  // A new form each time it opens
  const form = review ? (
    <Form key={review.id} review={review} onDone={onClose} />
  ) : (
    line && <Form key={`${line.package}-${line.offer}`} line={line} onDone={onClose} />
  );

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent title={title}>{form}</SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-160">
        <DialogHeader title={title} />
        {form}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  line,
  review,
  onDone,
}: { onDone: () => void } & (
  { line: ToReviewLine; review?: never } | { review: Review; line?: never }
)) {
  const t = useTranslations("Engage");
  const condition = useConditionLabel();
  const write = useWriteReview();
  const change = useChangeReview();
  const saving = write.isPending || change.isPending;
  const [stars, setStars] = useState(review?.stars ?? 0);
  const [title, setTitle] = useState(review?.title ?? "");
  const [text, setText] = useState(review?.text ?? "");
  const [pros, setPros] = useState(review?.pros.join(", ") ?? "");
  const [cons, setCons] = useState(review?.cons.join(", ") ?? "");
  const [recommend, setRecommend] = useState<boolean | undefined>(review?.recommend);
  const [photos, setPhotos] = useState<{ url: string; preview: string }[]>(
    review?.photos.map((url) => ({ url, preview: url })) ?? [],
  );
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  async function add(files: File[]) {
    setProblems([]);
    const room = files.slice(0, MAX_PHOTOS - photos.length);
    if (room.some((f) => f.size > MAX_PHOTO_BYTES)) return setProblems([t("photoTooBig")]);
    setUploading(true);
    try {
      for (const file of room) {
        const url = await uploadPhoto(file);
        setPhotos((p) => [...p, { url, preview: URL.createObjectURL(file) }]);
      }
    } catch (err) {
      setProblems([message(err) ?? t("photoFailed")]);
    } finally {
      setUploading(false);
    }
  }

  function submit() {
    const missing = [
      !stars && t("needStars"),
      text.trim().length < MIN_TEXT && t("needText", { n: MIN_TEXT }),
    ].filter((p): p is string => !!p);
    setProblems(missing);
    if (missing.length || saving) return;
    const body = {
      stars,
      title: title.trim() || t(`words.${WORDS[stars]}`),
      text: text.trim(),
      pros: listOf(pros),
      cons: listOf(cons),
      photos: photos.map((p) => p.url),
      recommend,
    };
    const done = {
      onSuccess: () => {
        notify.success(t(review ? "reviewSaved" : "reviewPosted"));
        onDone();
      },
      onError: (err: unknown) => setProblems([message(err) ?? t("failed")]),
    };
    if (review) change.mutate({ id: review.id, body }, done);
    else write.mutate({ ...body, package: line.package, offer: line.offer }, done);
  }

  const head = review
    ? {
        image: review.product.image,
        title: review.product.title,
        meta: [review.store.name, condition(review), ...review.options.map((o) => o.value)],
      }
    : {
        image: line.image,
        title: line.title,
        meta: [
          t("orderNo", { number: line.orderNumber }),
          line.store.name,
          condition(line),
          ...line.options.map((o) => o.value),
        ],
      };

  const label = "flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body";
  const toggle =
    "h-9.5 cursor-pointer rounded-sm border border-line-control bg-surface px-4 text-[13.5px] text-text-body transition-colors duration-(--duration-fast) aria-pressed:border-brand aria-pressed:bg-error-confirm aria-pressed:font-bold aria-pressed:text-brand-deep max-md:h-11 max-md:flex-1 max-md:rounded-lg";

  return (
    <div className="flex flex-col gap-3.5 pb-1">
      <div className="flex items-center gap-3 max-md:rounded-[18px] max-md:bg-page max-md:p-2">
        <LineImage line={head} className="size-14 rounded-[12px] max-md:bg-surface" />
        <span className="min-w-0 flex-1 text-[12.5px] text-text-label">
          <b className="block text-sm text-ink">{head.title}</b>
          {head.meta.join(" · ")}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[12.5px] font-semibold text-text-body">{t("yourRating")}</span>
        <div role="radiogroup" aria-label={t("yourRating")} className="flex">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={i === stars}
              aria-label={t("starsN", { count: i })}
              onClick={() => setStars(i)}
              className="flex size-10 cursor-pointer items-center justify-center rounded-sm max-md:size-11"
            >
              <Star
                className={cn(
                  "size-7 transition-[color,fill,scale] duration-(--duration-fast) ease-out",
                  i <= stars ? "scale-105 fill-amber text-amber" : "fill-surface text-line-strong",
                )}
                strokeWidth={1.6}
                aria-hidden
              />
            </button>
          ))}
        </div>
        <span aria-live="polite" className="text-[13px] font-semibold text-text-label">
          {t(`words.${WORDS[stars]}`)}
        </span>
      </div>

      <label className={label}>
        {t("reviewTitle")}
        <Input
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("titlePlaceholder")}
          className="font-normal"
        />
      </label>
      <label className={label}>
        {t("yourReview")}
        <Textarea
          rows={4}
          value={text}
          maxLength={3000}
          aria-invalid={problems.length > 0 && text.trim().length < MIN_TEXT}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("reviewPlaceholder")}
          className="font-normal"
        />
      </label>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <label className={label}>
          {t("pros")}
          <Input
            value={pros}
            onChange={(e) => setPros(e.target.value)}
            placeholder={t("prosPlaceholder")}
            className="font-normal"
          />
        </label>
        <label className={label}>
          {t("cons")}
          <Input
            value={cons}
            onChange={(e) => setCons(e.target.value)}
            placeholder={t("consPlaceholder")}
            className="font-normal"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[12.5px] font-semibold text-text-body max-md:w-full">
          {t("recommendQ")}
        </span>
        <div role="group" aria-label={t("recommendQ")} className="flex gap-1.5 max-md:w-full">
          {([true, false] as const).map((yes) => (
            <button
              key={String(yes)}
              type="button"
              aria-pressed={recommend === yes}
              onClick={() => setRecommend(recommend === yes ? undefined : yes)}
              className={toggle}
            >
              {t(yes ? "yes" : "no")}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <span key={p.url} className="relative size-16 overflow-hidden rounded-md bg-page">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the picked file */}
              <img
                src={p.preview}
                alt={t("photoN", { n: i + 1 })}
                className="size-full object-cover"
              />
              <button
                type="button"
                aria-label={t("removePhoto", { n: i + 1 })}
                onClick={() => setPhotos((all) => all.filter((x) => x !== p))}
                className="absolute end-1 top-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-ink/70 text-surface"
              >
                <X className="size-3" strokeWidth={2.5} aria-hidden />
              </button>
            </span>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={uploading}
              aria-busy={uploading}
              className="flex h-10.5 cursor-pointer items-center gap-2 rounded-md border border-dashed border-line-control bg-surface px-4 text-[13.5px] font-semibold text-ink disabled:cursor-default aria-busy:animate-pulse max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-lg max-md:border-transparent max-md:bg-soft"
            >
              <ImagePlus className="size-4" strokeWidth={1.8} aria-hidden />
              {t("addPhotos", { n: MAX_PHOTOS })}
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          aria-label={t("addPhotos", { n: MAX_PHOTOS })}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // so the same file can be picked again
            void add(files);
          }}
        />
      </div>

      <ProblemsBox problems={problems} />
      <div className="grid grid-cols-2 gap-2 md:flex">
        <Button onClick={submit} aria-busy={saving} className="max-md:h-12">
          {t(review ? "saveChanges" : "publish")}
        </Button>
        <Button variant="white" onClick={onDone} className="max-md:h-12 max-md:bg-soft">
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
