"use client";

import {
  ArrowUpRight,
  ChevronDown,
  Eye,
  EyeOff,
  PackageSearch,
  Pencil,
  Search,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Price } from "@/components/price";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  type AdminProduct,
  fieldsOf,
  type ProductStatus,
  useAdminBrands,
  useAdminCategories,
  useAdminMutation,
  useAdminProducts,
  useAdminTypes,
} from "@/modules/admin/use-admin";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Sheet, SheetContent } from "@/ui/sheet";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";
import { card, CatalogSections, mcard, PageHead, Pager, range, th, useN } from "./admin-parts";

const FILTERS = ["all", "live", "no_offers", "hidden"] as const;

export function StatePill({ status }: { status: ProductStatus }) {
  const t = useTranslations("Admin");
  if (status === "live") return <StatusPill status="live">{t("productStatus.live")}</StatusPill>;
  return (
    <StatusPill tone="grey" className="gap-1.5">
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", status === "hidden" ? "bg-text-label" : "bg-amber")}
      />
      {t(`productStatus.${status}`)}
    </StatusPill>
  );
}

/** Search, status filters, hide or show, and an inline editor (A2/M-Admin-Products). */
export function ProductsView() {
  const t = useTranslations("Admin");
  const n = useN();
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());
  const [status, setStatus] = useState<(typeof FILTERS)[number]>("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  // Phones and tablets edit in a bottom sheet; the product stays set while it slides away
  const [sheet, setSheet] = useState<AdminProduct | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { data } = useAdminProducts({ q: q || undefined, status, page });
  const hide = useAdminMutation(({ slug, hidden }: { slug: string; hidden: boolean }) =>
    api.PATCH("/api/admin/products/{slug}", { params: { path: { slug } }, body: { hidden } }),
  );
  const toggle = (p: AdminProduct) =>
    hide.mutate(
      { slug: p.slug, hidden: p.status !== "hidden" },
      {
        onSuccess: () =>
          notify.success(
            t(p.status === "hidden" ? "products.shown" : "products.hidden", { name: p.title }),
          ),
        onError: () => notify.error(t("saveFailed")),
      },
    );
  const clear = () => {
    setTyped("");
    setStatus("all");
    setPage(1);
  };
  const shown = !data
    ? ""
    : data.total === 0
      ? t("products.none")
      : t("products.shown2", {
          ...Object.fromEntries(
            Object.entries(range(page, data.pageSize, data.total)).map(([k, v]) => [k, n(v)]),
          ),
          total: n(data.total),
        });

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("catalog.products")}
        sub={data && t("products.sub", { n: n(data.counts.all) })}
        note={data && t("products.note", { n: n(data.counts.all) })}
      />
      <CatalogSections />
      <label className="relative w-full max-w-81 max-md:max-w-none">
        <Search
          className="absolute inset-y-0 start-3.5 my-auto size-4.5 text-text-label"
          strokeWidth={1.8}
          aria-hidden
        />
        <Input
          aria-label={t("products.search")}
          placeholder={t("products.search")}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setPage(1);
          }}
          className="ps-10 max-md:border-transparent"
        />
      </label>
      <div className="flex gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-5">
        {FILTERS.map((f) => (
          <Chip
            key={f}
            pressed={status === f}
            count={data ? n(data.counts[f]) : undefined}
            onClick={() => {
              setStatus(f);
              setPage(1);
            }}
          >
            {t(`productStatus.${f}`)}
          </Chip>
        ))}
      </div>

      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : data.products.length === 0 ? (
        <EmptyState
          icon={<PackageSearch strokeWidth={1.6} />}
          title={t("products.noMatch")}
          text={t("products.noMatchText")}
          action={
            <Button variant="white" size="44" onClick={clear}>
              {t("clearFilters")}
            </Button>
          }
        />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden max-md:hidden")}>
            <table className="w-full table-fixed text-[13.5px]">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[38%]")}>
                    {t("cols.product")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("cols.category")}
                  </th>
                  <th scope="col" className={cn(th, "w-[12%]")}>
                    {t("cols.type")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("cols.offers")}
                  </th>
                  <th scope="col" className={cn(th, "w-[12%]")}>
                    {t("cols.status")}
                  </th>
                  <th scope="col" className={cn(th, "w-[10%]")}>
                    <span className="sr-only">{t("cols.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.products.map((p) => {
                  const isOpen = open === p.slug;
                  return (
                    <Row
                      key={p.slug}
                      product={p}
                      open={isOpen}
                      onToggle={() => setOpen(isOpen ? null : p.slug)}
                      onHide={() => toggle(p)}
                    />
                  );
                })}
              </tbody>
            </table>
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </section>

          <div className="flex flex-col gap-2.5 md:hidden">
            {data.products.map((p) => (
              <article key={p.slug} className={cn(mcard, "flex flex-col gap-3 p-4")}>
                <div className="flex items-start gap-3">
                  <LineImage line={p} className="size-15 rounded-[14px]" />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/p/${p.slug}`}
                      className="inline-flex items-center gap-1 text-[14.5px] leading-5 font-bold hover:text-brand-text"
                    >
                      {p.title}
                      <ArrowUpRight
                        className="size-3.5 flex-none text-text-label rtl:-scale-x-100"
                        strokeWidth={2}
                        aria-hidden
                      />
                    </Link>
                    <span className="block text-[12.5px] text-text-label">
                      {p.brand} · {t("products.catType", { category: p.category, type: p.type })}
                    </span>
                  </span>
                  <StatePill status={p.status} />
                </div>
                <span className="text-[13px]">
                  <Offers product={p} inline />
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="ink"
                    size="48"
                    onClick={() => {
                      setSheet(p);
                      setSheetOpen(true);
                    }}
                  >
                    <Pencil className="size-4" strokeWidth={2} aria-hidden />
                    {t("products.edit")}
                  </Button>
                  <Button
                    variant="soft"
                    size="48"
                    disabled={hide.isPending}
                    onClick={() => toggle(p)}
                  >
                    {p.status === "hidden" ? (
                      <Eye className="size-4" strokeWidth={2} aria-hidden />
                    ) : (
                      <EyeOff className="size-4" strokeWidth={2} aria-hidden />
                    )}
                    {t(p.status === "hidden" ? "products.show" : "products.hide")}
                  </Button>
                </div>
              </article>
            ))}
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </div>
        </>
      )}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        {sheet && (
          <SheetContent
            title={t("products.editTitle")}
            description={sheet.title}
            icon={<LineImage line={sheet} className="size-12 rounded-xl" />}
          >
            <Editor key={sheet.slug} product={sheet} onDone={() => setSheetOpen(false)} sheet />
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

function Offers({ product: p, inline }: { product: AdminProduct; inline?: boolean }) {
  const t = useTranslations("Admin");
  const n = useN();
  if (!p.sellers) {
    return (
      <span className={cn(inline ? "" : "block", "text-text-label")}>{t("products.noOffers")}</span>
    );
  }
  return (
    <span className={cn("leading-[1.35]", inline && "flex gap-1.5")}>
      <span className="block">{t("products.sellers", { count: p.sellers, n: n(p.sellers) })}</span>
      {p.fromCents !== undefined && (
        <span className="block text-xs text-text-label">
          {t.rich("products.from", { price: () => <Price cents={p.fromCents!} /> })}
        </span>
      )}
    </span>
  );
}

function Row({
  product: p,
  open,
  onToggle,
  onHide,
}: {
  product: AdminProduct;
  open: boolean;
  onToggle: () => void;
  onHide: () => void;
}) {
  const t = useTranslations("Admin");
  const hidden = p.status === "hidden";
  const iconBtn =
    "flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control bg-surface hover:border-text-label";
  return (
    <>
      <tr className={cn("border-b border-line-divider", open && "border-b-0")}>
        <th scope="row" className="px-4 py-3 text-start font-normal">
          <span className="flex items-center gap-3">
            <LineImage line={p} className="size-11 rounded-[10px]" />
            <span className="min-w-0">
              <b className="block truncate">{p.title}</b>
              <span className="text-xs text-text-label">{p.brand}</span>
            </span>
          </span>
        </th>
        <td className="px-4 py-3">{p.category}</td>
        <td className="px-4 py-3">{p.type}</td>
        <td className="px-4 py-3">
          <Offers product={p} />
        </td>
        <td className="px-4 py-3">
          <StatePill status={p.status} />
        </td>
        <td className="px-4 py-3">
          <span className="flex justify-end gap-1.5">
            <button
              type="button"
              aria-label={t(hidden ? "products.showName" : "products.hideName", { name: p.title })}
              className={iconBtn}
              onClick={onHide}
            >
              {hidden ? (
                <EyeOff className="size-4" strokeWidth={1.8} aria-hidden />
              ) : (
                <Eye className="size-4" strokeWidth={1.8} aria-hidden />
              )}
            </button>
            <button
              type="button"
              aria-expanded={open}
              aria-label={t(open ? "products.closeName" : "products.editName", { name: p.title })}
              className={iconBtn}
              onClick={onToggle}
            >
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-(--duration-fast)",
                  open && "rotate-180",
                )}
                strokeWidth={1.8}
                aria-hidden
              />
            </button>
          </span>
        </td>
      </tr>
      <AnimatePresence initial={false}>
        {open && (
          <tr className="border-b border-line-divider">
            <td colSpan={6} className="px-4 pb-4">
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <Editor product={p} onDone={onToggle} />
              </motion.div>
            </td>
          </tr>
        )}
      </AnimatePresence>
    </>
  );
}

function Editor({
  product: p,
  onDone,
  sheet,
}: {
  product: AdminProduct;
  onDone: () => void;
  sheet?: boolean;
}) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const { data: brands } = useAdminBrands();
  const { data: categories } = useAdminCategories();
  const { data: types } = useAdminTypes();
  const type = types?.find((x) => x.name === p.type);
  // The product's own category, and those it can move to: the ones with its product type
  const current = categories?.find(
    (c) => c.name[locale] === p.category && c.productType.name === p.type,
  );
  const sameType = categories?.filter((c) => c.productType.id === current?.productType.id) ?? [];
  const [title, setTitle] = useState(p.title);
  // Null until picked: the product's own brand and category show once their lists load
  const [pickedBrand, setBrand] = useState<string | null>(null);
  const [pickedCategory, setCategory] = useState<string | null>(null);
  const brand = pickedBrand ?? brands?.find((b) => b.name === p.brand)?.slug ?? "";
  const category = pickedCategory ?? current?.slug ?? "";
  const save = useAdminMutation((body: { title?: string; brand?: string; category?: string }) =>
    api.PATCH("/api/admin/products/{slug}", { params: { path: { slug: p.slug } }, body }),
  );
  const errors = fieldsOf(save.error);
  const fields = type?.fields.filter((f) => !f.removed) ?? [];
  const shownFields = fields
    .slice(0, 4)
    .map((f) => f.label)
    .join(t("comma"));

  const submit = () =>
    save.mutate(
      {
        ...(title.trim() !== p.title && { title: title.trim() }),
        ...(brand && { brand }),
        ...(category && { category }),
      },
      {
        onSuccess: () => {
          notify.success(t("saved"));
          onDone();
        },
        onError: () => notify.error(t("saveFailed")),
      },
    );

  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        sheet ? "pt-2 pb-1" : "rounded-xl border border-line-card p-4",
      )}
    >
      <div className={cn("grid gap-3", sheet ? "grid-cols-2" : "grid-cols-[2fr_1fr_1fr]")}>
        <div className={cn("flex flex-col gap-1.5", sheet && "col-span-2")}>
          <Label htmlFor={`title-${p.slug}`}>{t("products.title")}</Label>
          <Input
            id={`title-${p.slug}`}
            value={title}
            aria-invalid={!!errors.title}
            onChange={(e) => setTitle(e.target.value)}
          />
          {errors.title && <span className="text-[13px] text-error-text">{errors.title}</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("products.brand")}</Label>
          <Select
            aria-label={t("products.brand")}
            value={brand}
            onValueChange={(v) => setBrand(v ?? "")}
            items={(brands ?? []).map((b) => ({ value: b.slug, label: b.name }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("products.category")}</Label>
          <Select
            aria-label={t("products.category")}
            value={category}
            onValueChange={(v) => setCategory(v ?? "")}
            items={sameType.map((c) => ({ value: c.slug, label: c.name[locale] }))}
          />
          {errors.category && (
            <span className="text-[13px] text-error-text">{errors.category}</span>
          )}
        </div>
      </div>
      {type && (
        <p className="text-[13px] text-text-support">
          {t.rich("products.typeLine", {
            type: type.name,
            fields:
              fields.length > 4
                ? t("products.andMore", { list: shownFields, n: fields.length - 4 })
                : shownFields,
            b: (c) => <b className="text-ink">{c}</b>,
          })}{" "}
          <Link href="/admin/types" className="font-semibold text-brand-text">
            {t("products.editType")}
          </Link>
        </p>
      )}
      {sheet ? (
        <>
          <span className="text-xs text-text-label">{t("products.translateNote")}</span>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/p/${p.slug}`} className={buttonVariants({ variant: "soft", size: "52" })}>
              {t("products.openPage")}
            </Link>
            <Button size="52" disabled={save.isPending} onClick={submit}>
              {t("products.save")}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="44" disabled={save.isPending} onClick={submit}>
            {t("products.save")}
          </Button>
          <Link href={`/p/${p.slug}`} className={buttonVariants({ variant: "white", size: "44" })}>
            {t("products.openPage")}
          </Link>
          <span className="text-xs text-text-label">{t("products.translateNote")}</span>
        </div>
      )}
    </div>
  );
}
