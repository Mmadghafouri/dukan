"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { useUnit } from "@/i18n/use-unit";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import type { Product } from "./pick";

type Specs = Product["specs"];

const card =
  "scroll-mt-20 rounded-3xl bg-surface p-4 md:scroll-mt-5 md:rounded-[16px] md:border md:border-line-card md:p-6";
const heading = "text-base font-extrabold md:text-lg";
const slide = { duration: 0.22, ease: "easeOut" } as const;
// What mobile shows before Read more and Show all: four lines, five specs
const CLOSED = 84;
const FIRST = 5;

function SpecValue({ spec: { value, unit } }: { spec: Specs[number] }) {
  const locale = useLocale() as Locale;
  const unitName = useUnit();
  // Words are in the page's language and follow its direction; "4,700 mAh" keeps its own
  if (typeof value === "string" && !unit) return value;
  return (
    <bdi>
      {typeof value === "number" ? formatNumber(value, locale) : value}
      {unit && ` ${unitName(unit)}`}
    </bdi>
  );
}

/** The first specs, next to the picture. */
export function Highlights({ specs, className }: { specs: Specs; className?: string }) {
  const t = useTranslations("ProductPage");
  return (
    <section aria-labelledby="highlights" className={cn(card, "md:p-4", className)}>
      <h2 id="highlights" className="pb-1.5 text-base font-extrabold md:text-sm md:font-bold">
        {t("highlights")}
      </h2>
      <dl>
        {specs.slice(0, 4).map((spec) => (
          <div
            key={spec.key}
            className="flex min-h-11 items-center justify-between gap-4 border-line-divider py-1.5 text-[13.5px] max-md:border-t md:min-h-9 md:not-last:border-b"
          >
            <dt className="text-text-label">{spec.label}</dt>
            <dd className="min-w-0 text-end font-semibold wrap-anywhere">
              <SpecValue spec={spec} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Desktop links to the sections below; the red underline slides to the one picked. */
export function SectionLinks({ links }: { links: { id: string; label: React.ReactNode }[] }) {
  const t = useTranslations("ProductPage");
  const [active, setActive] = useState(links[0]?.id);
  return (
    <nav
      aria-label={t("sections")}
      className="flex gap-7 border-b border-line-control text-[14.5px] font-semibold text-text-label max-md:hidden"
    >
      {links.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? "location" : undefined}
          onClick={() => setActive(id)}
          className="relative py-3 transition-colors duration-(--duration-fast) hover:text-ink aria-[current]:font-bold aria-[current]:text-ink"
        >
          {label}
          {active === id && (
            <motion.span
              layoutId="product-section"
              transition={slide}
              className="absolute inset-x-0 -bottom-px h-0.5 bg-brand"
            />
          )}
        </a>
      ))}
    </nav>
  );
}

export function Description({ text }: { text: string }) {
  const t = useTranslations("ProductPage");
  const [open, setOpen] = useState(false);
  // shortcut: guesses from the length whether the text passes four mobile lines; measure it if a short text gets the button
  const long = text.length > 160;
  return (
    <section id="description" aria-labelledby="description-title" className={card}>
      <h2 id="description-title" className={heading}>
        {t("description")}
      </h2>
      <motion.p
        initial={false}
        animate={{ height: long && !open ? CLOSED : "auto" }}
        transition={slide}
        className="mt-3 max-w-190 overflow-hidden text-sm leading-[21px] whitespace-pre-line text-text-body md:h-auto! md:leading-[1.7]"
      >
        {text}
      </motion.p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="mt-1 h-11 cursor-pointer rounded-sm text-[13.5px] font-bold text-brand-text md:hidden"
        >
          {open ? t("less") : t("more")}
        </button>
      )}
    </section>
  );
}

/** Every field of the product's type: two columns, or on mobile a list that opens. */
export function SpecTable({ specs }: { specs: Specs }) {
  const t = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const [open, setOpen] = useState(false);
  const n = formatNumber(specs.length, locale);
  const row = (spec: Specs[number]) => (
    <div
      key={spec.key}
      className="flex min-h-11 items-center justify-between gap-4 border-line-divider py-1.5 text-[13.5px] max-md:border-t md:grid md:grid-cols-[140px_1fr] md:gap-3 md:border-b md:py-2.5"
    >
      <dt className="text-text-label">{spec.label}</dt>
      <dd className="min-w-0 wrap-anywhere max-md:text-end max-md:font-semibold md:font-medium">
        <SpecValue spec={spec} />
      </dd>
    </div>
  );
  return (
    <section id="specs" aria-labelledby="specs-title" className={card}>
      <div className="flex items-center justify-between gap-4 pb-1.5">
        <h2 id="specs-title" className={heading}>
          {t("specs")}
        </h2>
        <span className="text-[12.5px] text-text-label md:hidden">
          {t("specCount", { count: specs.length, n })}
        </span>
      </div>
      <div className="md:grid md:grid-cols-2 md:gap-x-10">
        <dl className="md:contents">{specs.slice(0, FIRST).map(row)}</dl>
        {specs.length > FIRST && (
          <motion.dl
            initial={false}
            animate={{ height: open ? "auto" : 0 }}
            transition={slide}
            className="overflow-hidden md:contents"
          >
            {specs.slice(FIRST).map(row)}
          </motion.dl>
        )}
      </div>
      {specs.length > FIRST && (
        <Button
          variant="soft"
          size="44"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="mt-2 w-full font-bold md:hidden"
        >
          {open ? t("fewerSpecs") : t("allSpecs", { n })}
        </Button>
      )}
    </section>
  );
}
