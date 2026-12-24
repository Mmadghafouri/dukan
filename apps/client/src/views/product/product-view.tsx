"use client";

import { WifiOff } from "lucide-react";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { parseAsString, parseAsStringLiteral, useQueryState, useQueryStates } from "nuqs";
import { ViewTransition, useEffect, useMemo, useState } from "react";
import { Crumbs } from "@/components/crumbs";
import { Price } from "@/components/price";
import { ProductCard } from "@/components/product-card";
import { Rating } from "@/components/rating";
import { SectionHead } from "@/components/section-head";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn, keepLatinEnd } from "@/lib/utils";
import { openedCard, setOpenedCard } from "@/modules/catalog/opened-card";
import { useProduct } from "@/modules/catalog/use-catalog";
import { useRecordVisit } from "@/modules/visits/use-visits";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { listPage } from "@/views/product-list/product-list-view";
import { RecentStrip } from "@/widgets/recent-strip/recent-strip";
import { Description, Highlights, SectionLinks, SpecTable } from "./details";
import { Gallery } from "./gallery";
import { BuyBar } from "./buy-bar";
import { OfferBox, offerColumn, SoldOutBox } from "./offer-box";
import { Options } from "./options";
import { PriceHistory, usePriceChart } from "./price-history";
import { Questions } from "./questions";
import { Reviews } from "./reviews";
import { cheapest, offersOf, type Condition, type Product, type Variant } from "./pick";

const CONDITIONS = ["new", "used"] as const;
const top =
  "grid items-start gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20rem] xl:grid-rows-[auto_auto_1fr] xl:gap-y-0";

/** A product's page (A v2 · Product page, M-Product), with its reviews and questions. */
export function ProductView({ slug }: { slug: string }) {
  const t = useTranslations("ProductPage");
  const tc = useTranslations("Categories");
  const { data: product, isError, refetch } = useProduct(slug);

  if (product === null) notFound();
  if (isError && !product) {
    return (
      <main className={listPage}>
        <EmptyState
          icon={<WifiOff aria-hidden />}
          title={t("failed")}
          text={tc("failedText")}
          action={
            <Button variant="white" onClick={() => refetch()}>
              {tc("retry")}
            </Button>
          }
        />
      </main>
    );
  }
  return product ? <Loaded product={product} /> : <ProductSkeleton slug={slug} />;
}

function Loaded({ product }: { product: Product }) {
  const t = useTranslations("ProductPage");
  const tl = useTranslations("ProductList");
  const ts = useTranslations("Store");
  const th = useTranslations("Home");
  const te = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const { title, brand, categories, axes, variants, specs, similar } = product;
  useRecordVisit(product.slug);
  const priceHistory = usePriceChart(product.slug);

  // In the URL, so a used deal opens on its used offers
  const [asked, setCondition] = useQueryState("condition", parseAsStringLiteral(CONDITIONS));
  // The picked options are in the URL too (?storage=256gb&colour=silver), so a refreshed or shared
  // link opens on them. Nothing is picked at first: the page then opens on the best price, like
  // the product's card.
  const parsers = useMemo(
    () => Object.fromEntries(axes.map(({ key }) => [key, parseAsString])),
    [axes],
  );
  const [picked, setPicked] = useQueryStates(parsers);
  const pickedVariant = Object.values(picked).some(Boolean)
    ? variants.find((v) => axes.every(({ key }) => !picked[key] || v.axes[key] === picked[key]))
    : undefined;
  const [offerId, setOfferId] = useState<string>();
  const [photo, setPhoto] = useState<string>();

  const [card] = useState(() => openedCard(product.slug));
  // The next product may be opened from a link that has no picture
  useEffect(() => setOpenedCard(undefined), []);

  const variantFor = (condition: Condition) =>
    pickedVariant ?? cheapest(variants, condition) ?? variants[0];
  const condition: Condition =
    asked ?? (!cheapest(variants, "new") && cheapest(variants, "used") ? "used" : "new");
  const variant = variantFor(condition);
  const offers = offersOf(variant, condition);
  const offer = offers.find(({ id }) => id === offerId) ?? offers[0];

  const n = (value: number) => formatNumber(value, locale);
  const optionsOf = (of?: Variant) =>
    axes.flatMap(({ key, options }) => options.find((o) => o.value === of?.axes[key])?.label ?? []);
  const joined = ([first = "", ...rest]: string[]) =>
    rest.reduce((name, option) => t("option", { name, option }), first);
  const name = joined([title, ...optionsOf(variant)]);

  const sellerPhotos = !!offer?.photos.length;
  const photos = [...new Set(sellerPhotos ? offer.photos : product.images)];
  // The pressed one, else the variant's own
  const shown =
    [photo, variant?.image].find((src) => src !== undefined && photos.includes(src)) ?? photos[0];

  function pick(next: Variant) {
    void setPicked(Object.fromEntries(axes.map(({ key }) => [key, next.axes[key] ?? null])));
    setPhoto(undefined);
  }

  const category = categories.at(-1);
  const categoryHref = category ? `/c/${category.slug}` : "/search";
  return (
    // Room under the page for the mobile buy bar above the dock
    <main className={cn(listPage, offer && "max-md:pb-20")}>
      <Crumbs
        path={[
          ...(category ? [{ href: categoryHref, name: category.name }] : []),
          { href: `/b/${brand.slug}`, name: brand.name },
        ]}
        page={title}
      />
      <div className={top}>
        <Gallery
          slug={product.slug}
          title={name}
          photos={photos}
          shown={shown}
          onShow={setPhoto}
          off={offer?.compareAtCents ? offer.priceCents / offer.compareAtCents - 1 : 0}
          seller={sellerPhotos ? offer.store.name : undefined}
          transitionName={card?.transitionName}
          className="self-stretch xl:row-span-2"
        />

        <div className="flex min-w-0 flex-col gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:gap-4.5">
          <div className="flex flex-col gap-2">
            <Link
              href={`/b/${brand.slug}`}
              className="self-start rounded-sm text-[13px] font-bold text-brand-text hover:text-brand-deep"
            >
              {brand.name}
            </Link>
            <h1 className="text-xl leading-6.5 font-extrabold tracking-[-0.02em] wrap-anywhere md:text-[28px] md:leading-[1.2] rtl:tracking-normal">
              {keepLatinEnd(name)}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-text-support tabular-nums">
              <Rating value={product.rating} className="text-[13px] [&_svg]:size-4" />
              {product.ratingCount > 0 && (
                <span>
                  {ts("ratings", { count: product.ratingCount, n: n(product.ratingCount) })}
                </span>
              )}
              {product.soldCount > 0 && <span>{t("sold", { n: n(product.soldCount) })}</span>}
            </div>
          </div>
          <div className="flex flex-col gap-2 md:gap-2.5">
            <span className="text-[13px] text-text-label max-md:hidden">{tl("condition")}</span>
            <Segmented
              aria-label={tl("condition")}
              value={condition}
              onValueChange={(value) => void setCondition(value as Condition)}
              className="max-sm:*:px-0.5 max-sm:*:text-[12.5px]"
              options={CONDITIONS.map((value) => {
                const best = offersOf(variantFor(value), value)[0];
                return {
                  value,
                  label: best
                    ? t.rich(`${value}From`, { price: () => <Price cents={best.priceCents} /> })
                    : t(`${value}None`),
                };
              })}
            />
          </div>
          {variant && (
            <Options product={product} variant={variant} condition={condition} onPick={pick} />
          )}
        </div>

        <div className={cn(offerColumn, "xl:col-start-3 xl:row-span-3 xl:row-start-1")}>
          {offer ? (
            <OfferBox
              slug={product.slug}
              offer={offer}
              others={offers.filter(({ id }) => id !== offer.id)}
              condition={condition}
              onChoose={(id) => {
                setOfferId(id);
                setPhoto(undefined);
              }}
            />
          ) : (
            <SoldOutBox
              inStock={variants.flatMap((other) => {
                const best = offersOf(other, condition)[0];
                if (!best) return [];
                return {
                  id: other.id,
                  name: joined(optionsOf(other)),
                  priceCents: best.priceCents,
                  pick: () => pick(other),
                };
              })}
            />
          )}
        </div>

        {specs.length > 0 && (
          <Highlights specs={specs} className="min-w-0 xl:col-start-2 xl:row-start-2 xl:mt-6" />
        )}
      </div>

      <SectionLinks
        links={[
          ...(product.description ? [{ id: "description", label: t("description") }] : []),
          ...(specs.length > 0 ? [{ id: "specs", label: t("specs") }] : []),
          ...(priceHistory ? [{ id: "price", label: t("priceHistory") }] : []),
          {
            id: "reviews",
            label: te("reviewsCount", { count: product.ratingCount, n: n(product.ratingCount) }),
          },
          { id: "questions", label: te("questions") },
        ]}
      />
      {product.description && <Description text={product.description} />}
      {specs.length > 0 && <SpecTable specs={specs} />}
      {priceHistory && <PriceHistory history={priceHistory} />}
      <Reviews slug={product.slug} />
      <Questions slug={product.slug} />

      {similar.length > 0 && (
        <section className="mt-2 flex flex-col gap-3.5">
          <SectionHead title={t("similar")} href={categoryHref} link={th("viewAll")} />
          <ul className="-mx-5 flex snap-x scroll-ps-5 [scrollbar-width:none] gap-2.5 overflow-x-auto px-5 py-1 md:-mx-8 md:scroll-ps-8 md:gap-3.5 md:px-8 xl:mx-0 xl:grid xl:grid-cols-5 xl:overflow-visible xl:p-0">
            {similar.map((card) => (
              <li key={card.slug} className="grid w-41 flex-none snap-start md:w-56 xl:w-auto">
                <ProductCard product={card} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <RecentStrip except={product.slug} />

      {offer && <BuyBar offer={offer} title={name} image={shown} />}
    </main>
  );
}

/** While the product is on its way, and in the prerendered page. */
export function ProductSkeleton({ slug }: { slug?: string }) {
  const card = openedCard(slug);
  return (
    <main className={listPage}>
      <Skeleton className="h-5 w-64 max-md:hidden" />
      <div className={top}>
        {card ? (
          <div className="h-85 rounded-3xl bg-surface p-1.5 md:h-125 md:rounded-[20px] md:border md:border-line-card md:bg-page md:p-0">
            <ViewTransition name={card.transitionName} share="morph" default="none">
              {/* eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first */}
              <img
                src={card.image}
                alt=""
                className="size-full rounded-xl bg-page object-contain"
              />
            </ViewTransition>
          </div>
        ) : (
          <Skeleton className="h-85 rounded-3xl md:h-125 md:rounded-[20px]" />
        )}
        <Skeleton className="h-75 rounded-3xl md:h-125 md:rounded-[20px]" />
        <Skeleton className="h-100 rounded-3xl md:h-125 md:rounded-[16px]" />
      </div>
      <Skeleton className="h-40 rounded-3xl md:rounded-[16px]" />
    </main>
  );
}
