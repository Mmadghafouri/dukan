"use client";

import { Pencil, Plus, Search, Tag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { Price } from "@/components/price";
import { formatNumber, formatPrice, latinDigits } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  type CatalogMatch,
  fieldsOf,
  type SellerOffer,
  useCatalogSearch,
  useSellerMutation,
  useSellerOffers,
} from "@/modules/seller/use-seller";
import { centsToDollars, dollarsToCents } from "@/modules/wallet/dollars";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Stepper } from "@/ui/stepper";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";

const FILTERS = ["all", "active", "paused", "out_of_stock"] as const;
type Filter = (typeof FILTERS)[number];
const STATE_PILL = { active: "active", paused: "paused", out_of_stock: "outOfStock" } as const;
// "new" or a used grade, as the condition select offers them
const CONDITIONS = ["new", "like_new", "good", "fair"] as const;
type Condition = (typeof CONDITIONS)[number];
const SHIP_DAYS = [1, 2, 3, 5, 7];
const WARRANTY = [0, 3, 6, 12, 24];

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";
const offerName = (o: SellerOffer) => [o.product.title, o.variant.name].filter(Boolean).join(", ");

/** Sends an offer change; the panel refetches when it is saved. */
function useEditOffer() {
  return useSellerMutation(({ id, ...body }: { id: string } & Record<string, unknown>) =>
    api.PATCH("/api/seller/offers/{id}", { params: { path: { id } }, body }),
  );
}

/** Listings on catalog products, with Add an offer (A v2 · Offers, M-Sell-Offers). */
export function OffersView() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const params = useSearchParams();
  const { data: offers } = useSellerOffers();
  const [adding, setAdding] = useState(params.get("add") === "1");
  const [editing, setEditing] = useState<SellerOffer | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const count = (f: Filter) => offers?.filter((o) => f === "all" || o.state === f).length ?? 0;
  const words = q.trim().toLowerCase();
  const rows = (offers ?? []).filter(
    (o) =>
      (filter === "all" || o.state === filter) &&
      (!words || offerName(o).toLowerCase().includes(words)),
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.offers")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("offersSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">
          {t("listings", { count: count("all"), n: formatNumber(count("all"), locale) })}
        </span>
        <Button
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding);
            setEditing(null);
          }}
          className="max-md:h-13 max-md:w-full max-md:bg-surface max-md:text-ink max-md:hover:bg-surface"
        >
          <Plus className="size-4.5" strokeWidth={2} aria-hidden />
          {t("addOffer")}
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {adding && (
          <Reveal key="add">
            <AddOffer initial={params.get("q") ?? ""} onDone={() => setAdding(false)} />
          </Reveal>
        )}
        {editing && (
          <Reveal key={editing.id}>
            <EditOffer offer={editing} onDone={() => setEditing(null)} />
          </Reveal>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t("filterOffers")}
          className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
        >
          {FILTERS.map((f) => (
            <Chip
              key={f}
              pressed={filter === f}
              count={formatNumber(count(f), locale)}
              onClick={() => setFilter(f)}
            >
              {t(`offerFilters.${f}`)}
            </Chip>
          ))}
        </div>
        <label className="flex h-10 flex-[0_1_280px] items-center gap-2 rounded-md border border-line-control bg-surface px-3 text-text-label max-md:hidden">
          <Search className="size-4" strokeWidth={1.8} aria-hidden />
          <input
            aria-label={t("searchOffers")}
            placeholder={t("searchOffers")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none"
          />
        </label>
      </div>

      {!offers ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Tag strokeWidth={1.8} />}
          title={offers.length ? t("noOffersMatch") : t("noOffers")}
          text={offers.length ? t("noOffersMatchText") : t("noOffersText")}
          action={
            offers.length ? (
              <Button
                variant="white"
                onClick={() => {
                  setFilter("all");
                  setQ("");
                }}
              >
                {t("clearFilters")}
              </Button>
            ) : (
              <Button onClick={() => setAdding(true)}>{t("addOffer")}</Button>
            )
          }
        />
      ) : (
        <>
          <OffersTable rows={rows} onEdit={(o) => (setEditing(o), setAdding(false))} />
          <div className="flex flex-col gap-3 md:hidden">
            {rows.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Reveal({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="overflow-hidden"
    >
      {children}
    </motion.div>
  );
}

/** Only seller, You have it, or the best other price. */
function BuyBox({ offer, className }: { offer: SellerOffer; className?: string }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const best = offer.bestOther;
  const win = !best || offer.priceCents <= best.priceCents;
  return (
    <span
      className={cn(
        "text-[12.5px] font-bold",
        win ? "text-success-text" : "text-text-support",
        className,
      )}
    >
      {!best
        ? t("onlySeller")
        : win
          ? t("youHaveIt")
          : t("bestIs", { price: formatPrice(best.priceCents, locale) })}
    </span>
  );
}

function ConditionLine({ offer }: { offer: SellerOffer }) {
  const t = useTranslations("Seller");
  const product = useTranslations("Product");
  const locale = useLocale() as Locale;
  const condition =
    offer.condition === "new"
      ? product("grades.new")
      : t("usedGrade", { grade: product(`grades.${offer.grade ?? "good"}`) });
  return (
    <>
      {condition} ·{" "}
      {t("shipsIn", { count: offer.handlingDays, n: formatNumber(offer.handlingDays, locale) })}
    </>
  );
}

function OffersTable({ rows, onEdit }: { rows: SellerOffer[]; onEdit: (o: SellerOffer) => void }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const edit = useEditOffer();
  return (
    <div className={cn(card, "relative overflow-x-auto max-md:hidden")}>
      <table className="w-full min-w-215 text-[13.5px]">
        <thead>
          <tr className="bg-page text-xs text-text-label">
            {(
              [
                ["product", "w-[31%]"],
                ["price", "w-[11%] text-end"],
                ["stock", "w-[8%] text-end"],
                ["buyBox", "w-[17%]"],
                ["status", "w-[13%]"],
              ] as const
            ).map(([col, cls]) => (
              <th
                key={col}
                scope="col"
                className={cn("border-b border-line-card px-4 py-3 text-start font-semibold", cls)}
              >
                {t(`cols.${col}`)}
              </th>
            ))}
            <th scope="col" className="w-[20%] border-b border-line-card">
              <span className="sr-only">{t("cols.actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {rows.map((o) => (
              <motion.tr
                key={o.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="border-b border-line-divider last:border-0"
              >
                <td className="px-4 py-3">
                  <span className="flex items-center gap-3">
                    <LineImage line={o.product} className="size-11 rounded-md" />
                    <span className="min-w-0 leading-[1.35]">
                      <Link
                        href={`/p/${o.product.slug}`}
                        className="block font-semibold hover:text-brand"
                      >
                        {offerName(o)}
                      </Link>
                      <span className="block text-xs text-text-label">
                        <ConditionLine offer={o} />
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3 text-end">
                  <Price cents={o.priceCents} className="font-bold" />
                </td>
                <td className="px-4 py-3 text-end">
                  <span
                    className={cn(
                      "tabular-nums",
                      o.stock === 0 && "font-bold text-error-text",
                      o.stock > 0 && o.stock <= 3 && "font-bold text-amber-text",
                    )}
                  >
                    {formatNumber(o.stock, locale)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <BuyBox offer={o} />
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={STATE_PILL[o.state]}>
                    {t(`offerFilters.${o.state}`)}
                  </StatusPill>
                </td>
                <td className="px-4 py-3 text-end">
                  <span className="inline-flex gap-1.5">
                    <Button
                      variant="white"
                      size="44"
                      className="h-8.5 px-2.5 text-[12.5px]"
                      aria-label={t("editOf", { name: offerName(o) })}
                      onClick={() => onEdit(o)}
                    >
                      <Pencil className="size-3.5" strokeWidth={1.8} aria-hidden />
                      {t("edit")}
                    </Button>
                    <Button
                      variant="white"
                      size="44"
                      className="h-8.5 px-2.5 text-[12.5px]"
                      aria-label={t(o.state === "paused" ? "resumeOf" : "pauseOf", {
                        name: offerName(o),
                      })}
                      onClick={() =>
                        edit.mutate(
                          { id: o.id, paused: o.state !== "paused" },
                          { onError: () => notify.error(t("saveFailed")) },
                        )
                      }
                    >
                      {t(o.state === "paused" ? "resume" : "pause")}
                    </Button>
                  </span>
                </td>
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  );
}

function OfferCard({ offer }: { offer: SellerOffer }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const edit = useEditOffer();
  const save = (body: Record<string, unknown>) =>
    edit.mutate({ id: offer.id, ...body }, { onError: () => notify.error(t("saveFailed")) });
  const visible = offer.state !== "paused";
  return (
    <article className="flex flex-col gap-3 rounded-3xl bg-surface p-4">
      <div className="flex items-center gap-3">
        <LineImage line={offer.product} className="size-13 rounded-[14px]" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14.5px]">{offerName(offer)}</b>
          <span className="text-[12.5px] text-text-label">
            <ConditionLine offer={offer} />
          </span>
        </span>
        <StatusPill status={STATE_PILL[offer.state]}>{t(`offerFilters.${offer.state}`)}</StatusPill>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <Price cents={offer.priceCents} className="text-lg font-extrabold" />
          <BuyBox offer={offer} className="text-xs" />
        </span>
        <Stepper
          aria-label={t("stockOf", { name: offerName(offer) })}
          value={offer.stock}
          min={0}
          max={10_000}
          onValueCommitted={(v) => v !== null && v !== offer.stock && save({ stock: v })}
        />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line-divider pt-3">
        <span className="text-[12.5px] text-text-label">
          {offer.stock === 0
            ? t("outOfStock")
            : t("inStock", { n: formatNumber(offer.stock, locale) })}
        </span>
        <span className="flex items-center gap-2 text-[12.5px] text-text-label">
          {t("visible")}
          <Switch
            checked={visible}
            aria-label={t("visibleOf", { name: offerName(offer) })}
            onCheckedChange={(on) => save({ paused: !on })}
          />
        </span>
      </div>
    </article>
  );
}

/** Search the catalog, pick a version, then price, stock and the rest. */
function AddOffer({ initial, onDone }: { initial: string; onDone: () => void }) {
  const t = useTranslations("Seller");
  const product = useTranslations("Product");
  const locale = useLocale() as Locale;
  const [q, setQ] = useState(initial);
  const query = useDeferredValue(q.trim());
  const { data: found, isFetching } = useCatalogSearch(query);
  const [pick, setPick] = useState<{
    product: CatalogMatch;
    variant: CatalogMatch["variants"][number];
  } | null>(null);

  const rows = (found ?? []).flatMap((p) => p.variants.map((v) => ({ product: p, variant: v })));
  const nameOf = (r: NonNullable<typeof pick>) =>
    [r.product.title, r.variant.name].filter(Boolean).join(", ");
  const meta = (r: NonNullable<typeof pick>) =>
    [
      product("sellers", { count: r.variant.sellers, n: formatNumber(r.variant.sellers, locale) }),
      r.variant.bestCents !== undefined &&
        t("bestNow", { price: formatPrice(r.variant.bestCents, locale) }),
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <section className={cn(card, "flex flex-col gap-3.5 p-5 max-md:p-4")}>
      {pick ? (
        <OfferForm
          name={nameOf(pick)}
          meta={meta(pick)}
          image={pick.product.image}
          variant={pick.variant}
          onChange={() => setPick(null)}
          onDone={onDone}
        />
      ) : (
        <>
          <div>
            <h2 className="text-lg font-bold max-md:text-[15px]">{t("findProduct")}</h2>
            <span className="text-[12.5px] text-text-label">{t("findProductSub")}</span>
          </div>
          <label className="flex h-11.5 items-center gap-2 rounded-md border border-line-control px-3.5 text-text-label max-md:h-12 max-md:rounded-lg max-md:border-0 max-md:bg-page">
            <Search className="size-4.5" strokeWidth={1.8} aria-hidden />
            <input
              autoFocus
              aria-label={t("searchCatalog")}
              placeholder={t("searchCatalogPlaceholder")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none max-md:text-[15px]"
            />
          </label>
          {query.length >= 2 && (
            <div
              aria-busy={isFetching}
              className="flex max-h-75 flex-col overflow-y-auto rounded-xl border border-line-card max-md:border-0"
            >
              {rows.length === 0 && !isFetching ? (
                <p className="p-5 text-center text-[13.5px] text-text-label">{t("noMatch")}</p>
              ) : (
                rows.map((r) => {
                  const mine = r.variant.mine.length > 0;
                  return (
                    <div
                      key={r.variant.id}
                      className="flex items-center gap-3 border-b border-line-divider px-3 py-2.5 last:border-0 max-md:px-0"
                    >
                      <LineImage line={r.product} className="size-10 rounded-[10px]" />
                      <span className="min-w-0 flex-1">
                        <b className="block text-[13.5px]">{nameOf(r)}</b>
                        <span className="text-xs text-text-label">{meta(r)}</span>
                      </span>
                      {mine && (
                        <span className="text-[12.5px] font-semibold text-text-label max-md:hidden">
                          {t("youSellThis")}
                        </span>
                      )}
                      <Button
                        variant="white"
                        size="44"
                        className="h-9 px-3 text-[13px]"
                        onClick={() => setPick(r)}
                      >
                        {mine ? t("sellAnother") : t("sellThis")}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          )}
          <span className="text-[13px] text-text-support">
            {t.rich("cantFind", {
              link: (chunks) => (
                <Link href="/seller/products?new=1" className="font-bold text-brand-text">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </>
      )}
    </section>
  );
}

function OfferForm({
  name,
  meta,
  image,
  variant,
  onChange,
  onDone,
}: {
  name: string;
  meta: string;
  image?: string;
  variant: CatalogMatch["variants"][number];
  onChange: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("Seller");
  const product = useTranslations("Product");
  const locale = useLocale() as Locale;
  const taken = (c: Condition) =>
    variant.mine.some((m) => (c === "new" ? m.condition === "new" : m.grade === c));
  const [condition, setCondition] = useState<Condition>(CONDITIONS.find((c) => !taken(c)) ?? "new");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [days, setDays] = useState("1");
  const [warranty, setWarranty] = useState("0");
  const [problem, setProblem] = useState("");
  const add = useSellerMutation((body: Record<string, unknown>) =>
    api.POST("/api/seller/offers", { body: body as never }),
  );

  const cents = dollarsToCents(price);
  const best = variant.bestCents;
  const hint =
    best === undefined
      ? t("firstSeller")
      : cents === null
        ? t("hintBest", { price: formatPrice(best, locale) })
        : cents <= best
          ? t("hintWin", { price: formatPrice(cents, locale) })
          : t("hintAbove", {
              price: formatPrice(cents, locale),
              diff: formatPrice(cents - best, locale),
            });

  const publish = () => {
    const count = Number(latinDigits(stock.trim()));
    if (!cents || cents <= 0) return setProblem(t("enterPrice"));
    if (!stock.trim() || !Number.isInteger(count) || count < 0) return setProblem(t("enterStock"));
    if (taken(condition)) return setProblem(t("alreadySell"));
    add.mutate(
      {
        variant: variant.id,
        condition: condition === "new" ? "new" : "used",
        grade: condition === "new" ? undefined : condition,
        priceCents: cents,
        stock: count,
        handlingDays: Number(days),
        warrantyMonths: Number(warranty),
      },
      {
        onSuccess: () => {
          notify.success(t("published"));
          onDone();
        },
        onError: (e) => setProblem(Object.values(fieldsOf(e))[0] ?? t("saveFailed")),
      },
    );
  };

  const conditionLabel = (c: Condition) =>
    c === "new" ? product("grades.new") : t("usedGrade", { grade: product(`grades.${c}`) });

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <LineImage line={{ image }} className="size-12 rounded-md" />
        <span className="min-w-0 flex-1">
          <b className="block text-[15px]">{name}</b>
          <span className="text-[12.5px] text-text-label">{meta}</span>
        </span>
        <button
          type="button"
          onClick={onChange}
          className="h-11 text-[13.5px] font-bold text-text-body"
        >
          {t("changeProduct")}
        </button>
      </div>
      <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
        <Field>
          <Label htmlFor="offer-condition">{t("condition")}</Label>
          <Select
            id="offer-condition"
            value={condition}
            onValueChange={(v) => v && setCondition(v as Condition)}
            items={CONDITIONS.map((c) => ({ value: c, label: conditionLabel(c) }))}
          />
        </Field>
        <Field>
          <Label htmlFor="offer-price">{t("priceUsd")}</Label>
          <Input
            id="offer-price"
            inputMode="decimal"
            dir="ltr"
            placeholder="0.00"
            value={price}
            onChange={(e) => (setPrice(e.target.value), setProblem(""))}
          />
        </Field>
        <Field>
          <Label htmlFor="offer-stock">{t("stock")}</Label>
          <Input
            id="offer-stock"
            inputMode="numeric"
            dir="ltr"
            placeholder="0"
            value={stock}
            onChange={(e) => (setStock(e.target.value), setProblem(""))}
          />
        </Field>
        <Field>
          <Label htmlFor="offer-days">{t("shipsWithin")}</Label>
          <Select
            id="offer-days"
            value={days}
            onValueChange={(v) => v && setDays(v)}
            items={SHIP_DAYS.map((d) => ({
              value: String(d),
              label: t("days", { count: d, n: formatNumber(d, locale) }),
            }))}
          />
        </Field>
        <Field className="col-span-4 max-lg:col-span-2">
          <Label htmlFor="offer-warranty">{t("warranty")}</Label>
          <Select
            id="offer-warranty"
            value={warranty}
            onValueChange={(v) => v && setWarranty(v)}
            items={WARRANTY.map((m) => ({
              value: String(m),
              label: m
                ? t("warrantyMonths", { count: m, n: formatNumber(m, locale) })
                : t("noWarranty"),
            }))}
          />
        </Field>
      </div>
      <span className="text-[12.5px] text-text-support">{hint}</span>
      {problem && (
        <div
          role="alert"
          className="rounded-md bg-error-tint px-3 py-2.5 text-[13px] font-semibold text-error-text"
        >
          {problem}
        </div>
      )}
      <div className="flex gap-2 max-md:grid max-md:grid-cols-2">
        <Button onClick={publish} disabled={add.isPending}>
          {t("publish")}
        </Button>
        <Button variant="white" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}

function EditOffer({ offer, onDone }: { offer: SellerOffer; onDone: () => void }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [price, setPrice] = useState(centsToDollars(offer.priceCents));
  const [stock, setStock] = useState(String(offer.stock));
  const [problem, setProblem] = useState("");
  const edit = useEditOffer();

  const save = () => {
    const cents = dollarsToCents(price);
    const count = Number(latinDigits(stock.trim()));
    if (!cents || cents <= 0) return setProblem(t("enterPriceAbove"));
    if (!stock.trim() || !Number.isInteger(count) || count < 0) return setProblem(t("stockZero"));
    edit.mutate(
      { id: offer.id, priceCents: cents, stock: count },
      {
        onSuccess: () => {
          notify.success(t("saved"));
          onDone();
        },
        onError: (e) => setProblem(Object.values(fieldsOf(e))[0] ?? t("saveFailed")),
      },
    );
  };

  return (
    <section className={cn(card, "flex flex-col gap-3.5 border-ink p-5")}>
      <div className="flex items-center gap-3">
        <LineImage line={offer.product} className="size-12 rounded-md" />
        <span className="min-w-0 flex-1">
          <b className="block text-[15px]">{t("editTitle", { name: offerName(offer) })}</b>
          <span className="text-[12.5px] text-text-label">
            {offer.bestOther
              ? t("bestOther", {
                  price: formatPrice(offer.bestOther.priceCents, locale),
                  store: offer.bestOther.store,
                })
              : t("onlySellerLine")}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field>
          <Label htmlFor="edit-price">{t("priceUsd")}</Label>
          <Input
            id="edit-price"
            inputMode="decimal"
            dir="ltr"
            value={price}
            onChange={(e) => (setPrice(e.target.value), setProblem(""))}
          />
        </Field>
        <Field>
          <Label htmlFor="edit-stock">{t("stock")}</Label>
          <Input
            id="edit-stock"
            inputMode="numeric"
            dir="ltr"
            value={stock}
            onChange={(e) => (setStock(e.target.value), setProblem(""))}
          />
        </Field>
        <Field>
          <Label htmlFor="edit-condition">{t("condition")}</Label>
          <span
            id="edit-condition"
            className="flex h-11.5 items-center rounded-md bg-page px-3.5 text-sm text-text-support"
          >
            <ConditionLine offer={offer} />
          </span>
        </Field>
      </div>
      {problem && (
        <div
          role="alert"
          className="rounded-md bg-error-tint px-3 py-2.5 text-[13px] font-semibold text-error-text"
        >
          {problem}
        </div>
      )}
      <div className="flex gap-2">
        <Button onClick={save} disabled={edit.isPending}>
          {t("saveChanges")}
        </Button>
        <Button variant="white" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </section>
  );
}
