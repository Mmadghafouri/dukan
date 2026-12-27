"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Price } from "@/components/price";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { HomeContent } from "@/modules/home/use-home";
import { buttonVariants } from "@/ui/button";
import { UsedBox } from "./used-box";
import { useRotation } from "./use-rotation";

type Slide = HomeContent["slides"][number];

// Where the three price tags hang: on strings on desktop, tilted pills on mobile
const tagSpots = [
  "md:start-1.5 md:rotate-6 max-md:end-3 max-md:top-6.5 max-md:rotate-6",
  "md:start-[242px] md:-rotate-5 max-md:end-1.5 max-md:top-19 max-md:-rotate-4",
  "md:start-[184px] md:-rotate-3 max-md:end-3.5 max-md:top-31.5 max-md:rotate-5",
];

// Hero row (A v2 · Home): the slides, then the Used and For sellers boxes beside them.
// Mobile has the slides alone (M-Home); its Used box comes after the flash deals.
export function Hero({ slides }: { slides: Slide[] }) {
  const t = useTranslations("Home");
  const { index, pick, stop } = useRotation(slides.length, 4500);

  return (
    <section className="grid gap-4 lg:grid-cols-3">
      {slides.length > 0 && (
        <div
          role="group"
          aria-roledescription="carousel"
          aria-label={t("featured")}
          // Keyboard users read at their own pace
          onFocus={stop}
          className="relative lg:col-span-2"
        >
          {/* Every slide lies in the same cell, so the tallest one sets the height for all */}
          <div className="grid rounded-3xl bg-hero md:h-full">
            {slides.map((slide, i) => (
              <HeroSlide key={slide.product.slug} slide={slide} active={i === index} />
            ))}
          </div>
          <div className="flex justify-center max-md:mt-1.5 md:absolute md:start-10 md:bottom-3">
            {slides.map(({ product }, i) => (
              <button
                key={product.slug}
                type="button"
                aria-label={product.title}
                aria-current={i === index}
                onClick={() => pick(i)}
                className="flex h-6 cursor-pointer items-center rounded-full px-0.75"
              >
                <span
                  className={cn(
                    "h-1.25 w-1.25 rounded-full bg-line-strong transition-[width,background-color] duration-300 max-md:size-1.5",
                    i === index && "w-5.5 bg-ink max-md:w-4.5 max-md:bg-brand",
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 max-md:hidden md:max-lg:grid-cols-2 lg:grid-rows-2">
        <UsedBox slide={slides[0]} />
        <Link
          href="/account/sell"
          className="flex flex-col justify-between gap-4 rounded-[20px] bg-brand p-7 text-surface"
        >
          <span className="text-xs font-bold tracking-[.06em] uppercase rtl:tracking-normal">
            {t("forSellers")}
          </span>
          <span className="max-w-56 text-2xl leading-[1.15] font-extrabold tracking-[-0.02em] rtl:leading-normal rtl:tracking-normal">
            {t("openStore")}
          </span>
          <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
            {t("fee")}
            <ArrowRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          </span>
        </Link>
      </div>
    </section>
  );
}

function HeroSlide({ slide, active }: { slide: Slide; active: boolean }) {
  const t = useTranslations("Home");
  const tp = useTranslations("Product");
  const { title, product, priceTags } = slide;
  // One line a sentence, the last in red: "Same phone. / Four sellers. / You choose."
  const lines = title.split(/(?<=[.!?؟۔])\s+/);

  return (
    <div
      inert={!active}
      className={cn(
        "relative col-start-1 row-start-1 flex items-center overflow-hidden rounded-3xl transition-opacity duration-500 ease-out max-md:min-h-49 max-md:py-4 max-md:ps-5 md:min-h-95 md:gap-6 md:p-12 md:max-lg:p-8",
        !active && "opacity-0",
      )}
    >
      <div className="relative z-1 flex min-w-0 flex-1 flex-col gap-2.5 md:gap-5.5 md:self-stretch">
        <span className="truncate text-[12.5px] font-semibold text-text-label max-md:hidden">
          {t("pick")} · {product.title}
        </span>
        <span className="truncate text-[11px] font-extrabold tracking-[.06em] text-text-label uppercase md:hidden rtl:tracking-normal">
          {product.title}
        </span>
        <h2 className="text-[22px] leading-[1.18] font-extrabold tracking-[-0.02em] max-[359px]:text-[19px] md:flex md:flex-1 md:flex-col md:justify-center md:text-[40px] md:leading-[1.04] md:tracking-[-0.045em] xl:text-[46px] rtl:tracking-normal md:rtl:text-[34px] md:rtl:leading-[1.35] xl:rtl:text-[40px]">
          {lines.map((line, i) => (
            <span
              key={line}
              className={cn("block", i === lines.length - 1 && i > 0 && "text-brand")}
            >
              {line}
            </span>
          ))}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4.5 gap-y-3">
          {/* On mobile the whole slide opens the product */}
          <Link
            href={`/p/${product.slug}`}
            className={cn(
              buttonVariants({ variant: "ink", size: "48" }),
              "gap-2.5 px-6 text-[15px] font-bold max-md:h-9 max-md:gap-1.5 max-md:rounded-md max-md:px-3.5 max-md:text-[13px] max-md:max-[359px]:gap-1 max-md:max-[359px]:px-2.5 max-md:max-[359px]:text-[12.5px]",
            )}
          >
            {t("compare")}
            <ArrowRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          </Link>
          <Link
            href="/about"
            className="border-b-[1.5px] border-line-strong pb-0.5 text-sm font-semibold text-text-body hover:text-brand max-md:hidden"
          >
            {t("how")}
          </Link>
        </div>
      </div>
      {/* Pictures and price tags do not mirror in right-to-left pages */}
      <div
        dir="ltr"
        className="relative flex-none max-md:w-34 max-md:self-stretch max-md:max-[359px]:w-28 md:h-75 md:w-85 md:max-lg:w-80"
      >
        {product.image && (
          // The grey card hugs the photo, so wide and tall photos each get a card of their shape
          <div className="absolute flex items-center justify-center max-md:start-1 max-md:top-9.5 max-md:size-30 md:start-7.5 md:top-10 md:size-70">
            {/* eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first */}
            <img
              src={product.image}
              alt=""
              className="max-h-full max-w-full rounded-2xl bg-page object-contain p-[8%] md:rounded-[28px]"
            />
          </div>
        )}
        {priceTags.map(({ priceCents, condition, grade }, i) => {
          const lowest = priceTags.length > 1 && i === priceTags.length - 1;
          return (
            <div
              key={grade ?? condition}
              className={cn("absolute top-0 flex origin-top flex-col items-center", tagSpots[i])}
            >
              <span
                aria-hidden
                className={cn(
                  "w-[1.5px] bg-line-strong max-md:hidden",
                  i === 2 ? "h-37.5" : "h-15",
                )}
              />
              <span
                aria-hidden
                className="-mt-0.5 size-2.5 rounded-full border-2 border-line-strong bg-hero max-md:hidden"
              />
              <span
                className={cn(
                  "mt-0.5 flex min-w-19 flex-col items-center rounded-md bg-surface px-3.5 pt-2.5 pb-3 shadow-float max-md:mt-0 max-md:min-w-0 max-md:rounded-sm max-md:px-2.25 max-md:py-1.5 max-md:shadow-none",
                  lowest && "bg-brand text-surface",
                )}
              >
                <Price
                  cents={priceCents}
                  className="text-xl leading-tight font-bold tracking-[-0.02em] max-md:text-[12.5px] max-md:font-extrabold"
                />
                <span
                  dir="auto"
                  className={cn(
                    "text-[11.5px] text-text-label max-md:sr-only",
                    lowest && "text-surface",
                  )}
                >
                  {tp(`grades.${grade ?? "new"}`)}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <Link
        href={`/p/${product.slug}`}
        tabIndex={-1}
        aria-hidden
        className="absolute inset-0 z-1 md:hidden"
      />
    </div>
  );
}
