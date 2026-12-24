"use client";

import { ExternalLink, ImagePlus, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { formatMonth, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCategories } from "@/modules/catalog/use-catalog";
import { MAX_PHOTO_BYTES, uploadPhoto } from "@/modules/orders/use-orders";
import {
  fieldsOf,
  type SellerStore,
  useSellerMutation,
  useSellerStore,
} from "@/modules/seller/use-seller";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Field, FieldCounter, FieldHint, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";
import { RatingLine, StoreLogo } from "@/widgets/seller-menu/seller-menu";

const COUNTRIES = ["IQ", "IR", "TR"] as const;
const MAX_CATEGORIES = 3;
const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** How the store looks to buyers, with a live preview and Save (A v2 · Store profile). */
export function StoreView() {
  const t = useTranslations("Seller");
  const { data: store } = useSellerStore();
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.store")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("storeSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("whatBuyersSee")}</span>
        {store && (
          <Link
            href={`/s/${store.slug}`}
            className={buttonVariants({ variant: "white", className: "max-md:hidden" })}
          >
            <ExternalLink className="size-4.5" strokeWidth={1.8} aria-hidden />
            {t("viewStorefrontShort")}
          </Link>
        )}
      </div>
      {/* Keyed so a saved store starts the form from the saved values */}
      {store ? (
        <StoreForm key={store.name} store={store} />
      ) : (
        <Skeleton className="h-150 rounded-2xl max-md:rounded-3xl" />
      )}
    </>
  );
}

function StoreForm({ store }: { store: SellerStore }) {
  const t = useTranslations("Seller");
  const sell = useTranslations("Sell");
  const locale = useLocale() as Locale;
  const { data: tree } = useCategories();
  const [name, setName] = useState(store.name);
  const [logo, setLogo] = useState(store.logo);
  const [description, setDescription] = useState(store.description ?? "");
  const [email, setEmail] = useState(store.email ?? "");
  const [phone, setPhone] = useState(store.phone ?? "");
  const [country, setCountry] = useState<string>(store.country ?? "IQ");
  const [city, setCity] = useState(store.city ?? "");
  const [days, setDays] = useState(String(store.shipsWithinDays));
  const [categories, setCategories] = useState(store.categories);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = useSellerMutation((body: Record<string, unknown>) =>
    api.PATCH("/api/seller/store", { body: body as never }),
  );

  // The level below the departments, such as Phones and Audio
  const options = (tree ?? []).flatMap((d) =>
    d.children.map((c) => ({ slug: c.slug, name: c.name })),
  );
  const nameOf = (slug: string) => options.find((o) => o.slug === slug)?.name ?? slug;
  const toggle = (slug: string) =>
    setCategories(
      categories.includes(slug)
        ? categories.filter((c) => c !== slug)
        : categories.length < MAX_CATEGORIES
          ? [...categories, slug]
          : categories,
    );

  const upload = async (picked?: File) => {
    if (!picked) return;
    if (picked.size > MAX_PHOTO_BYTES) return notify.error(t("photoTooBig"));
    setUploading(true);
    try {
      setLogo(await uploadPhoto(picked));
    } catch {
      notify.error(t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    const local: Record<string, string> = {};
    if (name.trim().length < 3 || name.trim().length > 40) local.name = t("storeNameLength");
    if (description.trim().length < 20) local.description = t("descriptionLength");
    if (!categories.length) local.categories = t("pickMainCategory");
    if (Object.keys(local).length) return setProblems(local);
    save.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        // Only a new upload: the stored logo may come from elsewhere (the seed)
        logo: logo !== store.logo ? logo : undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        country,
        city: city.trim() || undefined,
        shipsWithinDays: Number(days),
        categories,
      },
      {
        onSuccess: () => notify.success(t("storeSaved")),
        onError: (e) => setProblems(fieldsOf(e)),
      },
    );
  };
  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => (set(v), setProblems({}));
  const preview = { ...store, name: name.trim() || store.name, logo };

  return (
    <div className="flex flex-wrap items-start gap-5 max-md:flex-col max-md:flex-nowrap max-md:items-stretch max-md:gap-3">
      <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5 max-md:gap-3">
        <section className={cn(card, "flex flex-col gap-4 p-5 max-md:p-4")}>
          <div className="flex items-center gap-4">
            <StoreLogo store={preview} className="size-16 rounded-[16px] text-xl" />
            <span className="flex flex-col items-start gap-1">
              <Button
                variant="white"
                size="44"
                disabled={uploading}
                onClick={() => file.current?.click()}
                className="max-md:bg-soft"
              >
                <ImagePlus className="size-4.5" strokeWidth={1.8} aria-hidden />
                {uploading ? t("uploading") : t("uploadLogo")}
              </Button>
              <FieldHint>{t("logoHint")}</FieldHint>
            </span>
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </div>
          <Field>
            <Label htmlFor="store-name">{t("storeName")}</Label>
            <Input
              id="store-name"
              maxLength={40}
              value={name}
              aria-invalid={!!problems.name}
              onChange={(e) => edit(setName)(e.target.value)}
            />
          </Field>
          <Field>
            <Label htmlFor="store-description">{t("shortDescription")}</Label>
            <Textarea
              id="store-description"
              rows={3}
              maxLength={160}
              value={description}
              aria-invalid={!!problems.description}
              onChange={(e) => edit(setDescription)(e.target.value)}
            />
            <FieldCounter value={description} max={160} />
          </Field>
        </section>

        <section className={cn(card, "flex flex-col gap-4 p-5 max-md:p-4")}>
          <h2 className="text-lg font-bold max-md:text-base max-md:font-extrabold">
            {t("contactShipping")}
          </h2>
          <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
            <Field>
              <Label htmlFor="store-email">{sell("email")}</Label>
              <Input
                id="store-email"
                type="email"
                placeholder="store@example.com"
                value={email}
                aria-invalid={!!problems.email}
                onChange={(e) => edit(setEmail)(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="store-phone">{sell("phone")}</Label>
              <Input
                id="store-phone"
                type="tel"
                inputMode="tel"
                placeholder="+964 7XX XXX XXXX"
                value={phone}
                aria-invalid={!!problems.phone}
                onChange={(e) => edit(setPhone)(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="store-country">{sell("country")}</Label>
              <Select
                id="store-country"
                value={country}
                onValueChange={(v) => v && edit(setCountry)(v)}
                items={COUNTRIES.map((c) => ({ value: c, label: sell(`countries.${c}`) }))}
              />
            </Field>
            <Field>
              <Label htmlFor="store-city">{sell("city")}</Label>
              <Input
                id="store-city"
                value={city}
                aria-invalid={!!problems.city}
                onChange={(e) => edit(setCity)(e.target.value)}
              />
            </Field>
          </div>
          <Field>
            <span className="text-[13px] font-semibold text-text-body">{t("usuallyShips")}</span>
            <Segmented
              aria-label={t("usuallyShips")}
              value={days}
              onValueChange={edit(setDays)}
              className="md:w-80"
              options={["1", "2", "3"].map((d) => ({
                value: d,
                label: t("days", { count: Number(d), n: formatNumber(Number(d), locale) }),
              }))}
            />
          </Field>
          <span className="flex items-center gap-2.5 rounded-xl bg-page px-3.5 py-3 text-[13px] text-text-body">
            <RotateCcw className="size-4 flex-none text-text-label" strokeWidth={1.8} aria-hidden />
            {t("returnsRule")}
          </span>
        </section>

        <section className={cn(card, "flex flex-col gap-3 p-5 max-md:p-4")}>
          <div>
            <h2 className="text-lg font-bold max-md:text-base max-md:font-extrabold">
              {t("mainCategories")}
            </h2>
            <span className="text-[12.5px] text-text-label">{t("upToThree")}</span>
          </div>
          <div role="group" aria-label={t("mainCategories")} className="flex flex-wrap gap-2">
            {options.map((o) => (
              <Chip
                key={o.slug}
                pressed={categories.includes(o.slug)}
                onClick={() => edit(toggle)(o.slug)}
              >
                {o.name}
              </Chip>
            ))}
          </div>
        </section>

        <ProblemsBox problems={Object.values(problems)} />
        <Button
          onClick={submit}
          disabled={save.isPending}
          className="self-start max-md:h-13 max-md:w-full"
        >
          {t("saveStore")}
        </Button>
      </div>

      <aside
        className={cn(
          card,
          "flex min-w-0 flex-[1_1_300px] flex-col gap-3 p-5 max-md:p-4 md:sticky md:top-(--sticky-top)",
        )}
      >
        <span className="text-xs font-bold tracking-wide text-text-label uppercase">
          {t("preview")}
        </span>
        <div className="flex items-center gap-3">
          <StoreLogo store={preview} className="size-13 rounded-[14px] text-[17px]" />
          <span className="min-w-0">
            <b className="block truncate text-base">{preview.name}</b>
            <span className="text-[12.5px] text-text-label">
              {[city.trim(), sell(`countries.${country as (typeof COUNTRIES)[number]}`)]
                .filter(Boolean)
                .join(t("comma"))}
            </span>
          </span>
        </div>
        <RatingLine store={store} className="text-[12.5px] text-text-support" />
        {description.trim() && (
          <p className="text-[13.5px] leading-normal text-text-body">{description}</p>
        )}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <span key={c} className="rounded-full bg-soft px-2.5 py-1 text-xs font-semibold">
                {nameOf(c)}
              </span>
            ))}
          </div>
        )}
        <span className="border-t border-line-divider pt-3 text-xs text-text-label">
          {t("sellerSince", { date: formatMonth(store.startedAt, locale) })} ·{" "}
          {t("shipsIn", { count: Number(days), n: formatNumber(Number(days), locale) })}
        </span>
      </aside>
    </div>
  );
}
