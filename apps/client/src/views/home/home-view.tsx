"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useHome, type HomeContent } from "@/modules/home/use-home";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { CategoriesCard } from "./categories-card";
import { FlashDeals } from "./flash-deals";
import { Hero } from "./hero";
import { BestSellers, CategoryRail, Fashion, NewArrivals, UsedDeals } from "./product-rows";
import { TopBrands } from "./top-brands";
import { TrustStrip } from "./trust-strip";
import { UsedBox } from "./used-box";
import { RecentStrip } from "@/widgets/recent-strip/recent-strip";

// Home (A v2 · Home, M-Home). The API decides the sections and their order.
export function HomeView() {
  const t = useTranslations("Home");
  const tc = useTranslations("Categories");
  const { data: home, isError, refetch } = useHome();

  return (
    <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-5 px-5 pt-4 md:gap-8 md:px-8 md:pt-6 md:pb-10">
      <h1 className="sr-only">{t("title")}</h1>
      {home ? (
        <>
          <Hero slides={home.slides} />
          {home.sections.map((section) => (
            <Section key={section.type + (section.category ?? "")} section={section} home={home} />
          ))}
        </>
      ) : isError ? (
        <EmptyState
          icon={<WifiOff aria-hidden />}
          title={t("failed")}
          text={t("failedText")}
          action={
            <Button variant="white" onClick={() => refetch()}>
              {tc("retry")}
            </Button>
          }
        />
      ) : (
        <HomeSkeleton />
      )}
    </main>
  );
}

function Section({
  section: { type, category },
  home,
}: {
  section: HomeContent["sections"][number];
  home: HomeContent;
}) {
  switch (type) {
    case "categories":
      return <CategoriesCard />;
    case "trust":
      return <TrustStrip />;
    case "flash_deals":
      return (
        <>
          {home.flashDeals && <FlashDeals deals={home.flashDeals} />}
          <UsedBox slide={home.slides[0]} className="md:hidden" />
        </>
      );
    case "best_sellers":
      return <BestSellers />;
    case "fashion":
      return <Fashion />;
    case "used_deals":
      return <UsedDeals />;
    case "new_arrivals":
      return <NewArrivals />;
    case "category_rail":
      return category ? <CategoryRail slug={category} /> : null;
    case "top_brands":
      return <TopBrands />;
    case "recently_viewed":
      return <RecentStrip desktopOnly />;
  }
}

function HomeSkeleton() {
  // At least a screen tall, so the footer does not show and then jump down when content arrives
  return (
    <div className="flex min-h-svh flex-col gap-5 md:gap-8">
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-49 rounded-3xl md:h-95 lg:col-span-2" />
        <div className="grid gap-4 max-md:hidden md:max-lg:grid-cols-2">
          <Skeleton className="min-h-45 rounded-[20px]" />
          <Skeleton className="min-h-45 rounded-[20px]" />
        </div>
      </div>
      <Skeleton className="h-20 rounded-[20px] md:h-56" />
      <Skeleton className="h-72 rounded-3xl md:h-100 md:rounded-[20px]" />
    </div>
  );
}
