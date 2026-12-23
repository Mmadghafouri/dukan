"use client";

import { ImagePlus, X } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  RETURN_REASONS,
  type ReturnReason,
  uploadPhoto,
  useRequestReturn,
} from "@/modules/orders/use-orders";
import { Button } from "@/ui/button";
import { ProblemsBox } from "@/ui/field";
import { Select } from "@/ui/select";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";

type Photo = { url: string; preview: string };

const message = (err: unknown) =>
  (err as { error?: { message?: string } } | undefined)?.error?.message;

/** Ask for a return: a reason, optional details and up to 3 photos, uploaded as they are picked. */
export function ReturnForm({ packageId, onClose }: { packageId: string; onClose: () => void }) {
  const t = useTranslations("Orders");
  const send = useRequestReturn();
  const [reason, setReason] = useState<ReturnReason>("changed_mind");
  const [details, setDetails] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function add(files: File[]) {
    setProblem(null);
    const room = files.slice(0, MAX_PHOTOS - photos.length);
    if (room.some((f) => f.size > MAX_PHOTO_BYTES)) return setProblem(t("photoTooBig"));
    setUploading(true);
    try {
      for (const file of room) {
        const url = await uploadPhoto(file);
        setPhotos((p) => [...p, { url, preview: URL.createObjectURL(file) }]);
      }
    } catch (err) {
      setProblem(message(err) ?? t("photoFailed"));
    } finally {
      setUploading(false);
    }
  }

  function submit() {
    setProblem(null);
    send.mutate(
      {
        id: packageId,
        reason,
        details: details.trim() || undefined,
        photos: photos.map((p) => p.url),
      },
      {
        onSuccess: () => {
          notify.success(t("returnSent"));
          onClose();
        },
        onError: (err) => setProblem(message(err) ?? t("failed")),
      },
    );
  }

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        role="group"
        aria-label={t("returnTitle")}
        className="flex flex-col gap-3 rounded-md border border-line-control p-3.5 max-md:border-0 max-md:bg-page"
      >
        <b className="text-sm">{t("returnTitle")}</b>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
          {t("reason")}
          <Select
            aria-label={t("reason")}
            value={reason}
            onValueChange={(v) => v && setReason(v as ReturnReason)}
            items={RETURN_REASONS.map((r) => ({ value: r, label: t(`reasons.${r}`) }))}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
          {t("returnDetails")}
          <Textarea
            value={details}
            maxLength={500}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t("detailsPlaceholder")}
            className="font-normal"
          />
        </label>
        <div className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
          {t("photos")}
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
                className="flex size-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-surface text-[11px] font-semibold text-text-label disabled:cursor-default aria-busy:animate-pulse max-md:border-solid max-md:border-transparent"
              >
                <ImagePlus className="size-4.5" strokeWidth={1.8} aria-hidden />
                {t("addPhoto")}
              </button>
            )}
          </div>
          <span className="font-normal text-text-label">{t("photosHint")}</span>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            aria-label={t("addPhoto")}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = ""; // so the same file can be picked again
              void add(files);
            }}
          />
        </div>
        {problem && <ProblemsBox problems={[problem]} />}
        <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
          <Button size="44" onClick={submit} disabled={uploading} aria-busy={send.isPending}>
            {t("sendReturn")}
          </Button>
          <Button size="44" variant="white" onClick={onClose}>
            {t("notNow")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
