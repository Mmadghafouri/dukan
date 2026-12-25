"use client";

import { ArrowDown, ArrowUp, Check, Eye, Pencil, Plus, Timer, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { formatDate } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminHome,
  fieldsOf,
  useAdminCategories,
  useAdminHome,
  useAdminMutation,
  useAdminProducts,
} from "@/modules/admin/use-admin";
import { Button, buttonVariants } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Skeleton } from "@/ui/skeleton";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";
import { PageHead, panel, SearchPick, useN } from "./admin-parts";

type Product = AdminHome["flashDeals"]["products"][number];
const MAX_SLIDES = 6;
const MAX_DEALS = 12;

const move = <T,>(list: T[], i: number, by: number) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
};

/** The page as the PUT takes it: product ids in place of products. */
const toBody = (h: AdminHome) => ({
  slides: h.slides.map((s) => ({ title: s.title, product: s.product.id, on: s.on })),
  sections: h.sections,
  flashDeals: { endsAt: h.flashDeals.endsAt, products: h.flashDeals.products.map((p) => p.id) },
});

/** Slides, sections and flash deals, saved as a draft on every change, then Publish. */
export function HomeView() {
  const t = useTranslations("Admin");
  const { data } = useAdminHome();
  // The change being saved shows at once; the server's answer replaces it
  const [pending, setPending] = useState<AdminHome>();
  const [justPublished, setJustPublished] = useState(false);
  const save = useAdminMutation((h: AdminHome) => api.PUT("/api/admin/home", { body: toBody(h) }));
  const publish = useAdminMutation(() => api.POST("/api/admin/home/publish"));
  const home = pending ?? data;

  const change = (next: AdminHome) => {
    setPending(next);
    setJustPublished(false);
    save.mutate(next, {
      onSettled: () => setPending(undefined),
      onError: (e) => notify.error(Object.values(fieldsOf(e))[0] ?? t("saveFailed")),
    });
  };
  const dirty = !!home?.unpublished || !!pending;
  const onPublish = () =>
    publish.mutate(undefined, {
      onSuccess: () => setJustPublished(true),
      onError: () => notify.error(t("saveFailed")),
    });

  return (
    <div className="flex flex-col gap-5 max-md:gap-3 max-md:pb-20">
      <PageHead
        title={t("pages.home")}
        sub={t("home.sub")}
        note={t("home.note")}
        action={
          <span className="flex gap-2 max-md:hidden">
            <Link href="/" className={buttonVariants({ variant: "white", size: "44" })}>
              <Eye className="size-4.5" strokeWidth={1.8} aria-hidden />
              {t("home.preview")}
            </Link>
            <Button
              size="44"
              disabled={!dirty || publish.isPending || save.isPending}
              className="disabled:cursor-default disabled:opacity-50"
              onClick={onPublish}
            >
              {t(dirty ? "home.publish" : "home.nothing")}
            </Button>
          </span>
        }
      />
      <AnimatePresence initial={false}>
        {(dirty || justPublished) && (
          <motion.p
            key={dirty ? "dirty" : "done"}
            role="status"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className={cn(
              "flex items-center gap-2.5 overflow-hidden rounded-md px-3.5 py-3 text-[13.5px]",
              dirty
                ? "bg-soft text-amber-text max-md:hidden"
                : "bg-success-tint font-semibold text-success-text max-md:rounded-[14px]",
            )}
          >
            {dirty ? (
              <span aria-hidden className="size-2 flex-none rounded-full bg-amber" />
            ) : (
              <Check className="size-4 flex-none" strokeWidth={2.2} aria-hidden />
            )}
            {t(dirty ? "home.unpublished" : "home.published")}
          </motion.p>
        )}
      </AnimatePresence>

      {!home ? (
        <>
          <Skeleton className="h-64 rounded-2xl max-md:rounded-3xl" />
          <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
        </>
      ) : (
        <>
          <Slides home={home} onChange={change} />
          <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-stretch gap-5 max-md:grid-cols-1 max-md:gap-3">
            <Sections home={home} onChange={change} />
            <Deals home={home} onChange={change} />
          </div>
        </>
      )}

      {/* Mobile: the Publish bar over the dock */}
      <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30 flex items-center gap-2 rounded-3xl bg-surface p-2.5 ps-4 shadow-[0_8px_24px_rgb(15_17_21/0.12)] md:hidden">
        <span className="flex-1 text-[13px] font-bold">
          {t(dirty ? "home.notLive" : "home.allLive")}
        </span>
        <Button
          size="48"
          disabled={!dirty || publish.isPending || save.isPending}
          className="disabled:cursor-default disabled:opacity-50"
          onClick={onPublish}
        >
          {t("home.publishShort")}
        </Button>
      </div>
    </div>
  );
}

function MoveButtons({
  label,
  first,
  last,
  onMove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onMove: (by: number) => void;
}) {
  const t = useTranslations("Admin");
  const cls =
    "flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control disabled:cursor-default disabled:opacity-40 max-md:size-10 max-md:border-0 max-md:bg-soft";
  return (
    <span className="flex gap-1.5 max-md:gap-1">
      <button
        type="button"
        className={cls}
        disabled={first}
        aria-label={t("home.up", { name: label })}
        onClick={() => onMove(-1)}
      >
        <ArrowUp className="size-4" strokeWidth={1.8} aria-hidden />
      </button>
      <button
        type="button"
        className={cls}
        disabled={last}
        aria-label={t("home.down", { name: label })}
        onClick={() => onMove(1)}
      >
        <ArrowDown className="size-4" strokeWidth={1.8} aria-hidden />
      </button>
    </span>
  );
}

const row =
  "flex items-center gap-3.5 border-t border-line-divider pt-3 max-md:min-h-18 max-md:gap-2.5 max-md:pt-0";
const box = cn(panel, "flex flex-col gap-3 px-5 py-4.5 max-md:gap-0 max-md:px-4 max-md:py-2");
const heading = "text-lg font-extrabold tracking-tight max-md:text-base";

function Slides({ home, onChange }: { home: AdminHome; onChange: (h: AdminHome) => void }) {
  const t = useTranslations("Admin");
  const n = useN();
  const [editing, setEditing] = useState<number>();
  const [adding, setAdding] = useState(false);
  const set = (slides: AdminHome["slides"]) => onChange({ ...home, slides });
  return (
    <section className={box}>
      <div className="flex items-center justify-between gap-3 max-md:my-1.5">
        <div>
          <h2 className={heading}>{t("home.carousel")}</h2>
          <span className="text-[13px] text-text-label max-md:hidden">
            {t("home.carouselNote")}
          </span>
        </div>
        {home.slides.length < MAX_SLIDES && (
          <Button
            size="44"
            variant="white"
            className="h-9.5 px-3.5 text-[13px] max-md:bg-soft"
            aria-expanded={adding}
            onClick={() => setAdding((a) => !a)}
          >
            <Plus className="size-4" strokeWidth={2} aria-hidden />
            {t("home.addSlide")}
          </Button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {adding && (
          <AddSlide
            onAdd={(title, product) => {
              set([...home.slides, { title, product, on: true }]);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
      </AnimatePresence>
      {home.slides.map((s, i) => (
        <motion.div layout key={s.product.id} className={row}>
          <span className="flex h-14 w-22 flex-none items-center justify-center rounded-md bg-page text-sm font-bold text-text-label max-md:h-11 max-md:w-16 max-md:rounded-[10px]">
            {n(i + 1)}
          </span>
          <span className={cn("min-w-0 flex-1", !s.on && "opacity-55")}>
            {editing === i ? (
              <TitleEdit
                title={s.title}
                onSave={(title) => {
                  set(home.slides.map((x, j) => (j === i ? { ...x, title } : x)));
                  setEditing(undefined);
                }}
                onCancel={() => setEditing(undefined)}
              />
            ) : (
              <>
                <b className="block truncate text-sm max-md:line-clamp-2! max-md:text-[13.5px] max-md:whitespace-normal">
                  {s.title}
                </b>
                <span className="block truncate text-[12.5px] text-text-label max-md:text-xs">
                  {t("home.opens", { product: s.product.title })}
                </span>
              </>
            )}
          </span>
          <MoveButtons
            label={s.title}
            first={i === 0}
            last={i === home.slides.length - 1}
            onMove={(by) => set(move(home.slides, i, by))}
          />
          <button
            type="button"
            aria-label={t("home.edit", { name: s.title })}
            className="flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control max-md:hidden"
            onClick={() => setEditing(i)}
          >
            <Pencil className="size-4" strokeWidth={1.8} aria-hidden />
          </button>
          <Switch
            checked={s.on}
            aria-label={t("home.show", { name: s.title })}
            onCheckedChange={(on) => set(home.slides.map((x, j) => (j === i ? { ...x, on } : x)))}
          />
        </motion.div>
      ))}
    </section>
  );
}

function TitleEdit({
  title,
  onSave,
  onCancel,
}: {
  title: string;
  onSave: (title: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("Admin");
  const [value, setValue] = useState(title);
  const ok = value.trim().length >= 2;
  return (
    <span className="flex items-center gap-2">
      <Input
        autoFocus
        aria-label={t("home.slideTitle")}
        value={value}
        maxLength={80}
        className="h-10"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && ok) onSave(value.trim());
          if (e.key === "Escape") onCancel();
        }}
      />
      <Button
        size="44"
        className="h-10 px-3.5 text-[13px]"
        disabled={!ok}
        onClick={() => onSave(value.trim())}
      >
        {t("home.save")}
      </Button>
    </span>
  );
}

/** Products found by name, for a new slide or deal. */
function useProductSearch() {
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());
  const products = useAdminProducts({ q: q || undefined, status: "live", page: 1 }).data?.products;
  return {
    typed,
    setTyped,
    options: (products ?? []).map((p) => ({ id: p.id, label: p.title, slug: p.slug })),
  };
}

function AddSlide({
  onAdd,
  onCancel,
}: {
  onAdd: (title: string, product: Product) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("Admin");
  const search = useProductSearch();
  const [product, setProduct] = useState<Product>();
  const [title, setTitle] = useState("");
  const ok = !!product && title.trim().length >= 2;
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3 rounded-xl bg-page p-3.5 max-md:mb-3 max-md:grid-cols-1">
        <SearchPick
          id="slide-product"
          label={t("home.slideProduct")}
          value={product && { id: product.id, label: product.title }}
          typed={search.typed}
          onType={search.setTyped}
          options={search.options}
          onPick={(p) => {
            const found = search.options.find((o) => o.id === p.id);
            setProduct({ id: p.id, title: p.label, slug: found?.slug ?? "" });
            if (!title) setTitle(p.label);
          }}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="slide-title">{t("home.slideTitle")}</Label>
          <Input
            id="slide-title"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={!ok} onClick={() => product && onAdd(title.trim(), product)}>
            {t("home.add")}
          </Button>
          <Button variant="white" onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

function Sections({ home, onChange }: { home: AdminHome; onChange: (h: AdminHome) => void }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const categories = useAdminCategories().data;
  const set = (sections: AdminHome["sections"]) => onChange({ ...home, sections });
  const nameOf = (s: AdminHome["sections"][number]) =>
    s.type === "category_rail"
      ? t("home.rail", {
          category:
            categories?.find((c) => c.slug === s.category)?.name[locale] ?? s.category ?? "",
        })
      : t(`home.sections.${s.type}`);
  return (
    <section className={cn(box, "gap-2.5")}>
      <div className="max-md:my-1.5">
        <h2 className={heading}>{t("home.sectionsTitle")}</h2>
        <span className="text-[13px] text-text-label">{t("home.sectionsNote")}</span>
      </div>
      {home.sections.map((s, i) => {
        const name = nameOf(s);
        return (
          <motion.div
            layout
            key={`${s.type}-${s.category ?? ""}`}
            className={cn(row, "gap-3 pt-2.5 max-md:min-h-16")}
          >
            <span className="w-5 text-[12.5px] font-bold text-text-label tabular-nums">
              {n(i + 1)}
            </span>
            <span className={cn("min-w-0 flex-1 text-[13.5px]", !s.on && "opacity-55")}>
              <b className="block truncate font-semibold max-md:font-bold">{name}</b>
              <span className="block truncate text-xs text-text-label">
                {t(`home.sources.${s.type}`, { n: n(home.flashDeals.products.length) })}
              </span>
            </span>
            <MoveButtons
              label={name}
              first={i === 0}
              last={i === home.sections.length - 1}
              onMove={(by) => set(move(home.sections, i, by))}
            />
            <Switch
              checked={s.on}
              aria-label={t("home.show", { name })}
              onCheckedChange={(on) =>
                set(home.sections.map((x, j) => (j === i ? { ...x, on } : x)))
              }
            />
          </motion.div>
        );
      })}
    </section>
  );
}

function Deals({ home, onChange }: { home: AdminHome; onChange: (h: AdminHome) => void }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const search = useProductSearch();
  const [adding, setAdding] = useState(false);
  const deals = home.flashDeals.products;
  const set = (products: Product[]) =>
    onChange({ ...home, flashDeals: { ...home.flashDeals, products } });
  const ends = formatDate(home.flashDeals.endsAt, locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <section className={box}>
      <div className="flex items-center justify-between gap-3 max-md:my-1.5">
        <h2 className={heading}>{t("home.deals")}</h2>
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-brand-tint px-2.5 text-xs font-bold text-brand-deep max-md:bg-transparent max-md:p-0 max-md:font-normal max-md:text-text-label">
          <Timer className="size-3.5 max-md:hidden" strokeWidth={2} aria-hidden />
          {t("home.ends", { when: ends })}
        </span>
      </div>
      <span className="-mt-1 text-[13px] text-text-label max-md:hidden">{t("home.dealsNote")}</span>
      {deals.length === 0 && (
        <p className="border-t border-line-divider pt-3 text-[13px] text-text-label max-md:pb-3">
          {t("home.noDeals")}
        </p>
      )}
      <AnimatePresence initial={false}>
        {deals.map((d, i) => (
          <motion.div
            layout
            key={d.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, height: 0 }}
            className={cn(row, "gap-3 pt-2.5 max-md:min-h-16")}
          >
            <Link
              href={`/p/${d.slug}`}
              className="min-w-0 flex-1 truncate text-[13px] font-semibold hover:text-brand max-md:text-[13.5px] max-md:font-bold"
            >
              {d.title}
            </Link>
            <button
              type="button"
              aria-label={t("home.removeDeal", { name: d.title })}
              className="flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control max-md:size-10 max-md:rounded-xl max-md:border-0 max-md:bg-soft"
              onClick={() => set(deals.filter((_, j) => j !== i))}
            >
              <X className="size-4" strokeWidth={1.8} aria-hidden />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
      {deals.length < MAX_DEALS &&
        (adding ? (
          <div className="flex flex-col gap-2 pt-1 max-md:pb-3">
            <SearchPick
              id="deal-product"
              label={t("home.dealProduct")}
              typed={search.typed}
              onType={search.setTyped}
              options={search.options.filter((o) => !deals.some((d) => d.id === o.id))}
              onPick={(p) => {
                const found = search.options.find((o) => o.id === p.id);
                set([...deals, { id: p.id, title: p.label, slug: found?.slug ?? "" }]);
                setAdding(false);
              }}
            />
            <Button
              variant="white"
              size="44"
              className="self-start"
              onClick={() => setAdding(false)}
            >
              {t("cancel")}
            </Button>
          </div>
        ) : (
          <Button
            size="44"
            variant="white"
            className="mt-auto h-9.5 self-start px-3.5 text-[13px] max-md:my-3 max-md:bg-soft"
            onClick={() => setAdding(true)}
          >
            <Plus className="size-4" strokeWidth={2} aria-hidden />
            {t("home.addDeal")}
          </Button>
        ))}
    </section>
  );
}
