"use client";

import { Tabs } from "@base-ui/react/tabs";
import { ChevronRight, TextAlignStart, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useBrands, useCategories } from "@/modules/catalog/use-catalog";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { Skeleton } from "@/ui/skeleton";

type Category = components["schemas"]["Category"];

const chevron = "size-4 flex-none rtl:-scale-x-100";
const railItem =
  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-3.5 py-2.75 text-start text-sm text-ink transition-colors duration-(--duration-fast)";
const eyebrow = "text-xs font-bold tracking-[.08em] uppercase rtl:tracking-normal";

const slugsIn = (category: Category): string[] => [
  category.slug,
  ...category.children.flatMap(slugsIn),
];

// "All categories" and its mega menu (Home states · Categories mega menu)
export function CategoryMenu() {
  const t = useTranslations("Categories");
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/* The pill reaches 14 px past the row's start, so its label lines up with the logo. Opens
          on hover too; the close delay forgives a pointer that slips off on its way to the menu */}
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={250}
        className="-ms-3.5 flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.75 font-bold text-ink transition-colors duration-(--duration-base) ease-(--ease-out) hover:bg-soft data-popup-open:bg-ink data-popup-open:text-surface"
      >
        <TextAlignStart className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        {t("all")}
      </PopoverTrigger>
      <PopoverContent
        dim
        align="start"
        alignOffset={14}
        sideOffset={13}
        aria-label={t("all")}
        // A slower, longer glide than other popovers: it is a large panel opened by hover
        className="max-h-(--available-height) w-304 max-w-[calc(100vw-4rem)] overflow-y-auto rounded-xl p-0 duration-(--duration-page) ease-(--ease-out) data-ending-style:-translate-y-2 data-starting-style:-translate-y-2"
      >
        <Departments onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function Departments({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations("Categories");
  const { data: departments, isError, refetch } = useCategories();
  const { data: brands = [] } = useBrands();
  const [picked, setPicked] = useState<string>();

  if (isError) {
    return (
      <EmptyState
        icon={<WifiOff aria-hidden />}
        title={t("failed")}
        text={t("failedText")}
        action={
          <Button variant="white" onClick={() => refetch()}>
            {t("retry")}
          </Button>
        }
        className="md:border-0"
      />
    );
  }
  if (!departments) return <DepartmentsSkeleton />;

  return (
    <Tabs.Root
      orientation="vertical"
      value={picked ?? departments[0]?.slug}
      onValueChange={setPicked}
      className="grid min-h-105 grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)_260px]"
    >
      <div className="flex flex-col gap-0.5 border-e border-line-divider bg-page p-3">
        <Tabs.List
          activateOnFocus
          aria-label={t("departments")}
          className="relative isolate flex flex-col gap-0.5"
        >
          {/* One pink highlight that glides to the department under the pointer */}
          <Tabs.Indicator className="absolute inset-x-0 top-0 -z-1 h-(--active-tab-height) translate-y-(--active-tab-top) rounded-sm bg-brand-tint transition-[translate,height] duration-(--duration-base) ease-(--ease-out)" />
          {departments.map(({ slug, name }) => (
            <Tabs.Tab
              key={slug}
              value={slug}
              // Touch has no hover: there a tap picks the department
              onPointerEnter={(e) => e.pointerType === "mouse" && setPicked(slug)}
              className={cn(railItem, "data-active:font-bold data-active:text-brand-deep")}
            >
              {name}
              <ChevronRight className={chevron} aria-hidden />
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Link
          href="/search?condition=used"
          onClick={onNavigate}
          className={cn(railItem, "hover:bg-soft")}
        >
          {t("used")}
          <ChevronRight className={chevron} aria-hidden />
        </Link>
      </div>

      {departments.map((department) => {
        const slugs = slugsIn(department);
        const top = brands.filter((b) => b.categories.some((c) => slugs.includes(c))).slice(0, 6);
        return (
          <Tabs.Panel
            key={department.slug}
            value={department.slug}
            tabIndex={-1}
            // All panels share one cell, so a leaving panel never pushes the new one down while
            // the pointer sweeps the rail; the new one fades in, the old one goes at once
            className="col-start-2 row-start-1 flex flex-col gap-6 px-7 py-6 transition-opacity duration-(--duration-base) ease-(--ease-out) data-ending-style:opacity-0 data-ending-style:duration-0 data-starting-style:opacity-0"
          >
            <MenuLink href={`/c/${department.slug}`} onClick={onNavigate} className="font-bold">
              {t("seeAll", { name: department.name })}
            </MenuLink>
            <ul className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              {department.children.map((group) => (
                <li key={group.slug} className="flex min-w-0 flex-col gap-2.25">
                  <MenuLink
                    href={`/c/${group.slug}`}
                    onClick={onNavigate}
                    className="font-extrabold"
                  >
                    {group.name}
                  </MenuLink>
                  {group.children.map(({ slug, name }) => (
                    <Link
                      key={slug}
                      href={`/c/${slug}`}
                      onClick={onNavigate}
                      className="rounded-sm text-[13.5px] text-text-support hover:text-brand"
                    >
                      {name}
                    </Link>
                  ))}
                </li>
              ))}
            </ul>
            {top.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <p className={cn(eyebrow, "text-text-label")}>
                  {t("topBrands", { name: department.name })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {top.map(({ slug, name }) => (
                    <Link
                      key={slug}
                      href={`/b/${slug}`}
                      onClick={onNavigate}
                      className="flex h-9 items-center rounded-sm border border-line-card px-3 text-[13px] font-bold text-ink transition-colors duration-(--duration-fast) hover:border-text-label"
                    >
                      {name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Tabs.Panel>
        );
      })}

      <div className="col-start-3 row-start-1 p-4 max-lg:hidden">
        <Link
          href="/search?discount=true"
          onClick={onNavigate}
          className="flex h-full flex-col justify-between gap-3 rounded-[16px] bg-navy p-5 text-surface"
        >
          <span className={cn(eyebrow, "text-surface/70")}>{t("thisWeek")}</span>
          <span className="text-[22px] leading-[1.2] font-extrabold">{t("promo")}</span>
          <span
            aria-hidden
            className="flex h-37.5 items-center justify-center rounded-md bg-surface/8"
          >
            <span className="h-2/5 w-3/5 rounded-[6px] bg-navy-border/70" />
          </span>
          <span className="flex items-center gap-1 text-[13.5px] font-bold">
            {t("shopDeal")}
            <ChevronRight className={chevron} aria-hidden />
          </span>
        </Link>
      </div>
    </Tabs.Root>
  );
}

function MenuLink({ className, children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "flex items-center gap-1 self-start rounded-sm text-sm text-ink hover:text-brand",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRight className="size-3.5 flex-none rtl:-scale-x-100" strokeWidth={2.4} aria-hidden />
    </Link>
  );
}

function DepartmentsSkeleton() {
  return (
    <div className="grid min-h-105 grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)_260px]">
      <div className="flex flex-col gap-2 border-e border-line-divider bg-page p-3">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
      <div className="grid grid-cols-2 content-start gap-6 px-7 py-6 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <div className="p-4 max-lg:hidden">
        <Skeleton className="h-full rounded-[16px]" />
      </div>
    </div>
  );
}
