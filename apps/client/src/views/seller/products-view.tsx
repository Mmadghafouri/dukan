"use client";

import { Box, CircleCheck, ImagePlus, Plus, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useRef, useState } from "react";
import { formatDate, formatNumber, latinDigits } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import { useBrands, useCategories } from "@/modules/catalog/use-catalog";
import { useAutoProcessing, uploadPhoto, MAX_PHOTO_BYTES } from "@/modules/orders/use-orders";
import {
  fieldsOf,
  type SellerProduct,
  type TypeField,
  useDuplicates,
  useSellerMutation,
  useSellerProducts,
  useTypeFields,
} from "@/modules/seller/use-seller";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Field, FieldCounter, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";

type Category = components["schemas"]["Category"];
const FILTERS = ["all", "live", "pending", "rejected", "merged"] as const;
type Filter = (typeof FILTERS)[number];
const MAX_PHOTOS = 8;
const TOP_LEVEL = "__top";

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";
const box = "flex flex-col gap-3 rounded-xl bg-page p-3.5";
const NOTE = {
  draft: "bg-page text-text-body",
  pending: "bg-page text-text-body",
  live: "bg-page text-text-body",
  rejected: "bg-error-tint text-error-text",
  merged: "bg-navy-tint text-navy-text",
} as const;

/** Leaf categories as "Phones › Smartphones", for the submit form. */
function leaves(tree: Category[], parent?: string): { value: string; label: string }[] {
  return tree.flatMap((c) =>
    c.children.length
      ? leaves(c.children, c.name)
      : [{ value: c.slug, label: parent ? `${parent} › ${c.name}` : c.name }],
  );
}

/** Departments and the level below them: where a new category can go. */
const parents = (tree: Category[]) =>
  tree.flatMap((d) => [
    { value: d.slug, label: d.name },
    ...d.children
      .filter((c) => c.children.length)
      .map((c) => ({ value: c.slug, label: `${d.name} › ${c.name}` })),
  ]);

/** Products the seller added to the catalog, and Submit a product (A v2 · My products). */
export function ProductsView() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const params = useSearchParams();
  const { data: products } = useSellerProducts();
  const [open, setOpen] = useState(params.get("new") === "1");
  const [filter, setFilter] = useState<Filter>("all");

  const count = (f: Filter) => products?.filter((p) => f === "all" || p.status === f).length ?? 0;
  const rows = (products ?? []).filter((p) => filter === "all" || p.status === filter);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.products")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("productsSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("reviewedFirst")}</span>
        <Button
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="max-md:h-13 max-md:w-full max-md:bg-surface max-md:text-ink max-md:hover:bg-surface"
        >
          <Plus className="size-4.5" strokeWidth={2} aria-hidden />
          {t("submitProduct")}
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="form"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <SubmitForm
              onDone={() => {
                setOpen(false);
                setFilter("all");
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div
        role="group"
        aria-label={t("filterProducts")}
        className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
      >
        {FILTERS.map((f) => (
          <Chip
            key={f}
            pressed={filter === f}
            count={formatNumber(count(f), locale)}
            onClick={() => setFilter(f)}
          >
            {t(`productFilters.${f}`)}
          </Chip>
        ))}
      </div>

      {!products ? (
        <div className="flex flex-col gap-3.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl max-md:rounded-3xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Box strokeWidth={1.8} />}
          title={products.length ? t("noProductsMatch") : t("noProducts")}
          text={products.length ? t("noProductsMatchText") : t("noProductsText")}
          action={
            products.length ? (
              <Button variant="white" onClick={() => setFilter("all")}>
                {t("clearFilters")}
              </Button>
            ) : (
              <Button onClick={() => setOpen(true)}>{t("submitProduct")}</Button>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-3.5 max-md:gap-3">
          <AnimatePresence initial={false}>
            {rows.map((p) => (
              <motion.div
                key={p.slug}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <ProductCard product={p} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}

function ProductCard({ product: p }: { product: SellerProduct }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const auto = useAutoProcessing().data;
  const [fixing, setFixing] = useState(false);
  const note =
    p.status === "rejected"
      ? t("notes.rejected", { reason: p.rejectReason ?? "" })
      : p.status === "merged" && p.mergedInto
        ? t("notes.merged", { title: p.mergedInto.title })
        : p.status === "pending"
          ? auto?.on
            ? t("notes.pendingAuto", { n: formatNumber(auto.seconds, locale) })
            : t("notes.pending")
          : p.status === "live"
            ? t("notes.live")
            : null;

  return (
    <article className={cn(card, "flex flex-col gap-3 px-5 py-4.5 max-md:p-4")}>
      <div className="flex items-center gap-3.5 max-md:gap-3">
        <LineImage line={p} className="size-13 rounded-md max-md:rounded-[14px]" />
        <span className="min-w-0 flex-1">
          <b className="block text-[15px] max-md:truncate max-md:text-[14.5px] max-md:rtl:max-h-lh max-md:rtl:wrap-anywhere max-md:rtl:whitespace-normal">
            {p.title}
          </b>
          <span className="text-[12.5px] text-text-label">
            {p.category} ·{" "}
            {t("submittedOn", {
              date: formatDate(p.createdAt, locale, { day: "numeric", month: "short" }),
            })}
          </span>
        </span>
        <StatusPill status={p.status === "draft" ? "pending" : p.status}>
          {t(`productFilters.${p.status === "draft" ? "pending" : p.status}`)}
        </StatusPill>
      </div>
      {note && (
        <p className={cn("rounded-xl px-3.5 py-2.5 text-[13.5px] leading-normal", NOTE[p.status])}>
          {note}
        </p>
      )}
      {p.status === "rejected" &&
        (fixing ? (
          <Resubmit slug={p.slug} onDone={() => setFixing(false)} />
        ) : (
          <Button
            size="44"
            className="self-start max-md:h-13 max-md:w-full"
            onClick={() => setFixing(true)}
          >
            {t("fixResubmit")}
          </Button>
        ))}
      {p.status === "live" && (
        <div className="flex gap-2 max-md:grid max-md:grid-cols-2">
          <Link
            href="/seller/offers"
            className={cn(
              buttonVariants({ variant: "white", size: "44" }),
              "max-[359px]:px-2 max-[359px]:text-[13px] max-[359px]:leading-tight max-[359px]:whitespace-normal",
            )}
          >
            {t("viewOffer")}
          </Link>
          <Link
            href={`/p/${p.slug}`}
            className={cn(
              buttonVariants({ variant: "white", size: "44" }),
              "max-[359px]:px-2 max-[359px]:text-[13px] max-[359px]:leading-tight max-[359px]:whitespace-normal",
            )}
          >
            {t("seePage")}
          </Link>
        </div>
      )}
    </article>
  );
}

/** Photos picked and uploaded one by one, with remove; up to `max`. */
function PhotoPicker({
  photos,
  onChange,
  invalid,
}: {
  photos: string[];
  onChange: (photos: string[]) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const add = async (files: FileList | null) => {
    const picked = [...(files ?? [])].slice(0, MAX_PHOTOS - photos.length);
    if (picked.some((f) => f.size > MAX_PHOTO_BYTES)) return notify.error(t("photoTooBig"));
    setBusy(true);
    try {
      onChange([...photos, ...(await Promise.all(picked.map(uploadPhoto)))]);
    } catch {
      notify.error(t("uploadFailed"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {photos.map((url) => (
        <span key={url} className="relative">
          <LineImage line={{ image: url }} className="size-14 rounded-md" />
          <button
            type="button"
            aria-label={t("removePhoto")}
            onClick={() => onChange(photos.filter((p) => p !== url))}
            className="absolute -end-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-surface"
          >
            <X className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </span>
      ))}
      {photos.length < MAX_PHOTOS && (
        <button
          type="button"
          data-invalid={invalid || undefined}
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-page px-4 text-[13.5px] font-semibold text-text-body data-invalid:border-brand max-md:h-13 max-md:rounded-lg"
        >
          <ImagePlus className="size-4.5" strokeWidth={1.8} aria-hidden />
          {busy ? t("uploading") : t("addPhotos", { n: formatNumber(MAX_PHOTOS, locale) })}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => add(e.target.files)}
      />
    </div>
  );
}

function Resubmit({ slug, onDone }: { slug: string; onDone: () => void }) {
  const t = useTranslations("Seller");
  const [photos, setPhotos] = useState<string[]>([]);
  const [missing, setMissing] = useState(false);
  const send = useSellerMutation((body: { photos: string[] }) =>
    api.POST("/api/seller/products/{slug}/resubmit", { params: { path: { slug } }, body }),
  );
  return (
    <div className={box}>
      <span className="text-[13.5px] font-semibold">{t("newPhotos")}</span>
      <PhotoPicker
        photos={photos}
        onChange={(p) => (setPhotos(p), setMissing(false))}
        invalid={missing}
      />
      {missing && (
        <span role="alert" className="text-[12.5px] font-semibold text-error-text">
          {t("addOnePhoto")}
        </span>
      )}
      <div className="flex gap-2 max-md:grid max-md:grid-cols-2">
        <Button
          size="44"
          disabled={send.isPending}
          onClick={() =>
            photos.length
              ? send.mutate(
                  { photos },
                  {
                    onSuccess: () => (notify.success(t("resubmitted")), onDone()),
                    onError: () => notify.error(t("saveFailed")),
                  },
                )
              : setMissing(true)
          }
        >
          {t("sendForReview")}
        </Button>
        <Button size="44" variant="white" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}

/** "Can't find your category?": a request an admin handles (never automatic). */
function CategoryRequest({ tree, onClose }: { tree: Category[]; onClose: () => void }) {
  const t = useTranslations("Seller");
  const [name, setName] = useState("");
  const [parent, setParent] = useState(tree[0]?.slug ?? TOP_LEVEL);
  const [note, setNote] = useState("");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<string | null>(null);
  const options = [...parents(tree), { value: TOP_LEVEL, label: t("topLevel") }];
  const send = useSellerMutation((body: { name: string; parent?: string; note: string }) =>
    api.POST("/api/requests/category", { body }),
  );

  if (sent) {
    return (
      <div role="status" className={cn(box, "flex-row items-center gap-3")}>
        <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-success-tint text-success-text">
          <CircleCheck className="size-4.5" strokeWidth={1.8} aria-hidden />
        </span>
        <span className="flex-1 text-[13.5px] leading-[1.45]">
          <b>{t("requestSent", { line: sent })}</b>
          <span className="block text-text-label">{t("requestSentSub")}</span>
        </span>
      </div>
    );
  }

  const submit = () => {
    const local: Record<string, string> = {};
    if (name.trim().length < 2 || name.trim().length > 40) local.name = t("nameLength");
    if (note.trim().length < 3) local.note = t("saySomething");
    if (Object.keys(local).length) return setProblems(local);
    send.mutate(
      { name: name.trim(), parent: parent === TOP_LEVEL ? undefined : parent, note: note.trim() },
      {
        onSuccess: () =>
          setSent(
            t("sentLine", {
              name: name.trim(),
              parent: options.find((o) => o.value === parent)?.label ?? "",
            }),
          ),
        onError: (e) => setProblems(fieldsOf(e)),
      },
    );
  };

  return (
    <div role="group" aria-label={t("requestCategory")} className={box}>
      <div>
        <b className="block text-[14.5px]">{t("requestCategory")}</b>
        <span className="text-[12.5px] text-text-label">{t("requestCategorySub")}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <Field>
          <Label htmlFor="cr-name">{t("categoryName")}</Label>
          <Input
            id="cr-name"
            maxLength={40}
            placeholder={t("categoryNamePlaceholder")}
            value={name}
            aria-invalid={!!problems.name}
            onChange={(e) => (setName(e.target.value), setProblems({}))}
          />
        </Field>
        <Field>
          <Label htmlFor="cr-parent">{t("goesUnder")}</Label>
          <Select
            id="cr-parent"
            value={parent}
            onValueChange={(v) => v && setParent(v)}
            items={options}
          />
        </Field>
        <Field className="col-span-2 max-md:col-span-1">
          <Label htmlFor="cr-note">{t("whatListed")}</Label>
          <Input
            id="cr-note"
            placeholder={t("whatListedPlaceholder")}
            value={note}
            aria-invalid={!!problems.note}
            onChange={(e) => (setNote(e.target.value), setProblems({}))}
          />
        </Field>
      </div>
      <ProblemsBox problems={Object.values(problems)} />
      <div className="flex gap-2 max-md:grid max-md:grid-cols-2">
        <Button variant="ink" size="44" onClick={submit} disabled={send.isPending}>
          {t("sendRequest")}
        </Button>
        <Button variant="white" size="44" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}

/** One field of the category's product type: chips for a variant field, else a select or input. */
function TypeInput({
  field,
  value,
  onChange,
  invalid,
}: {
  field: TypeField;
  value: string | string[] | undefined;
  onChange: (value: string | string[]) => void;
  invalid: boolean;
}) {
  const t = useTranslations("Seller");
  const id = `field-${field.key}`;
  const label = field.unit ? `${field.label} (${field.unit})` : field.label;
  if (field.axis && field.choices) {
    const picked = (value as string[] | undefined) ?? [];
    return (
      <Field className="col-span-3 max-md:col-span-1">
        <span className="text-[13px] font-semibold text-text-body" id={id}>
          {label} <span className="font-normal text-text-label">· {t("pickAll")}</span>
        </span>
        <div
          role="group"
          aria-labelledby={id}
          className={cn(
            "flex flex-wrap gap-2",
            invalid && "rounded-md ring-1 ring-brand ring-offset-2",
          )}
        >
          {field.choices.map((c) => (
            <Chip
              key={c.key}
              pressed={picked.includes(c.key)}
              onClick={() =>
                onChange(
                  picked.includes(c.key) ? picked.filter((k) => k !== c.key) : [...picked, c.key],
                )
              }
            >
              {c.label}
            </Chip>
          ))}
        </div>
      </Field>
    );
  }
  return (
    <Field>
      <Label htmlFor={id}>
        {label}
        {!field.required && <span className="font-normal text-text-label"> · {t("optional")}</span>}
      </Label>
      {field.choices ? (
        <Select
          id={id}
          value={(value as string) ?? null}
          onValueChange={(v) => v && onChange(v)}
          placeholder={t("pick")}
          items={field.choices.map((c) => ({ value: c.key, label: c.label }))}
        />
      ) : (
        <Input
          id={id}
          inputMode={field.kind === "number" ? "decimal" : undefined}
          value={(value as string) ?? ""}
          aria-invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

function SubmitForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("Seller");
  const { data: tree } = useCategories();
  const { data: brands } = useBrands();
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [values, setValues] = useState<Record<string, string | string[]>>({});
  const [barcode, setBarcode] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const { data: fields } = useTypeFields(category);
  const typed = useDeferredValue(title.trim());
  const { data: dupes } = useDuplicates(brand, typed);
  const submit = useSellerMutation((body: Record<string, unknown>) =>
    api.POST("/api/seller/products", { body: body as never }),
  );

  const categories = tree ? leaves(tree) : [];
  const categoryName = categories
    .find((c) => c.value === category)
    ?.label.split(" › ")
    .at(-1);

  const send = () => {
    const local: Record<string, string> = {};
    if (!category) local.category = t("pickCategory");
    if (!brand) local.brand = t("pickBrand");
    if (title.trim().length < 3) local.title = t("titleLength");
    if (!photos.length) local.photos = t("addOnePhoto");
    const body = {
      category,
      brand,
      title: title.trim(),
      description: description.trim() || undefined,
      photos,
      barcode: barcode.trim() || undefined,
      values: {} as Record<string, string | number>,
      versions: {} as Record<string, string[]>,
    };
    for (const f of fields ?? []) {
      const v = values[f.key];
      if (f.axis) {
        if (!(v as string[] | undefined)?.length)
          local[`versions.${f.key}`] = t("pickOneOf", { field: f.label });
        else body.versions[f.key] = v as string[];
        continue;
      }
      const text = typeof v === "string" ? v.trim() : "";
      if (!text) {
        if (f.required) local[`values.${f.key}`] = t("required", { field: f.label });
        continue;
      }
      if (f.kind === "number") {
        const num = Number(latinDigits(text).replace("٫", "."));
        if (Number.isNaN(num)) local[`values.${f.key}`] = t("enterNumber", { field: f.label });
        else body.values[f.key] = num;
      } else body.values[f.key] = text;
    }
    if (Object.keys(local).length) return setProblems(local);
    submit.mutate(body, {
      onSuccess: () => (notify.success(t("submitted")), onDone()),
      onError: (e) => setProblems(fieldsOf(e)),
    });
  };
  const clear = (key: string) =>
    problems[key] &&
    setProblems(Object.fromEntries(Object.entries(problems).filter(([k]) => k !== key)));

  return (
    <section className={cn(card, "flex flex-col gap-4 p-5 max-md:p-4")}>
      <div>
        <h2 className="text-lg font-bold max-md:text-[15px]">{t("newProduct")}</h2>
        <span className="text-[12.5px] text-text-label">{t("newProductSub")}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <Field>
          <Label htmlFor="np-category">{t("category")}</Label>
          <Select
            id="np-category"
            value={category || null}
            placeholder={t("pick")}
            onValueChange={(v) => {
              if (!v) return;
              setCategory(v);
              setValues({});
              clear("category");
            }}
            items={categories}
          />
          <button
            type="button"
            aria-expanded={asking}
            onClick={() => setAsking(!asking)}
            className="flex min-h-8 items-center gap-1.5 self-start text-[13px] font-semibold text-text-body hover:text-ink"
          >
            <Plus className="size-4" strokeWidth={1.8} aria-hidden />
            {t("cantFindCategory")}
          </button>
        </Field>
        <Field>
          <Label htmlFor="np-brand">{t("brand")}</Label>
          <Select
            id="np-brand"
            value={brand || null}
            placeholder={t("pick")}
            onValueChange={(v) => v && (setBrand(v), clear("brand"))}
            items={(brands ?? []).map((b) => ({ value: b.slug, label: b.name }))}
          />
        </Field>
        <Field className="col-span-2 max-md:col-span-1">
          <Label htmlFor="np-title">{t("title")}</Label>
          <Input
            id="np-title"
            maxLength={120}
            placeholder={t("titlePlaceholder")}
            value={title}
            aria-invalid={!!problems.title}
            onChange={(e) => (setTitle(e.target.value), clear("title"))}
          />
        </Field>
      </div>

      {asking && tree && <CategoryRequest tree={tree} onClose={() => setAsking(false)} />}

      {!!dupes?.length && (
        <div className={box}>
          <span className="flex items-center gap-2 text-[13.5px] font-bold">
            <TriangleAlert className="size-4.5 text-amber" strokeWidth={1.8} aria-hidden />
            {t("maybeExists")}
          </span>
          {dupes.map((d) => (
            <div
              key={d.slug}
              className="flex items-center gap-3 rounded-[10px] bg-surface px-2.5 py-2"
            >
              <LineImage line={d} className="size-9 rounded-sm" />
              <span className="min-w-0 flex-1 text-[13.5px] font-semibold">{d.title}</span>
              <Link
                href={`/seller/offers?add=1&q=${encodeURIComponent(d.title)}`}
                className={buttonVariants({
                  variant: "white",
                  size: "44",
                  className: "h-8.5 px-3 text-[12.5px]",
                })}
              >
                {t("sellInstead")}
              </Link>
            </div>
          ))}
          <span className="text-[12.5px] text-text-support">{t("copiesSlow")}</span>
        </div>
      )}

      <Field>
        <Label htmlFor="np-description">
          {t("description")} <span className="font-normal text-text-label">· {t("optional")}</span>
        </Label>
        <Textarea
          id="np-description"
          rows={4}
          maxLength={3000}
          placeholder={t("descriptionPlaceholder")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <FieldCounter value={description} max={3000} />
      </Field>

      {category && (
        <div className="flex flex-col gap-2">
          <b className="text-[13.5px]">{t("detailsFor", { category: categoryName ?? "" })}</b>
          <span className="-mt-1 text-[12.5px] text-text-label">{t("detailsSub")}</span>
          {!fields ? (
            <Skeleton className="h-20" />
          ) : (
            <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2 max-md:grid-cols-1">
              {fields.map((f) => (
                <TypeInput
                  key={f.key}
                  field={f}
                  value={values[f.key]}
                  invalid={!!problems[`values.${f.key}`] || !!problems[`versions.${f.key}`]}
                  onChange={(v) => {
                    setValues({ ...values, [f.key]: v });
                    clear(`values.${f.key}`);
                    clear(`versions.${f.key}`);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <Field>
          <Label htmlFor="np-barcode">
            {t("barcode")} <span className="font-normal text-text-label">· {t("optional")}</span>
          </Label>
          <Input
            id="np-barcode"
            inputMode="numeric"
            dir="ltr"
            placeholder={t("barcodePlaceholder")}
            value={barcode}
            onChange={(e) => (setBarcode(e.target.value), clear("barcode"))}
          />
        </Field>
        <Field>
          <span className="text-[13px] font-semibold text-text-body">{t("photos")}</span>
          <PhotoPicker
            photos={photos}
            invalid={!!problems.photos}
            onChange={(p) => (setPhotos(p), clear("photos"))}
          />
        </Field>
      </div>

      <ProblemsBox title={t("fixThese")} problems={Object.values(problems)} />
      <div className="flex gap-2 max-md:grid max-md:grid-cols-2">
        <Button onClick={send} disabled={submit.isPending}>
          {t("sendForReview")}
        </Button>
        <Button variant="white" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </section>
  );
}
