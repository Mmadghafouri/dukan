"use client";

import { BellOff, CheckCheck, Settings } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  CATEGORIES,
  type NoticeCategory,
  type NoticeFilter,
  type NoticePrefs,
  useMarkRead,
  useNotifications,
  usePrefs,
  useSetPref,
} from "@/modules/notifications/use-notifications";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";
import { NoticeRow } from "@/widgets/notifications/notice-row";

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";
const filters: NoticeFilter[] = ["all", "unread", ...CATEGORIES];
const linkButton =
  "flex min-h-8 cursor-pointer items-center gap-1.5 text-[13px] font-bold text-brand-text md:hidden";

/** The full list with filters, and which notifications to get (A v2 · Notifications, M-Notifications). */
export function NotificationsView() {
  const t = useTranslations("Notices");
  const locale = useLocale() as Locale;
  const [filter, setFilter] = useState<NoticeFilter>("all");
  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useNotifications(filter);
  const markRead = useMarkRead();
  const rows = data?.pages.flatMap((p) => p.notifications) ?? [];
  const unread = data?.pages[0]?.unreadCount ?? 0;
  const n = formatNumber(unread, locale);
  const markAll = () => markRead.mutate(undefined);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div className="max-md:flex max-md:w-full max-md:items-baseline max-md:justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label tabular-nums max-md:mt-0 max-md:text-[12.5px]">
            {unread ? t("unread", { n }) : t("caughtUp")}
          </p>
        </div>
        <Button variant="white" className="max-md:hidden" onClick={markAll} disabled={!unread}>
          <CheckCheck className="size-4" strokeWidth={1.8} aria-hidden />
          {t("markAll")}
        </Button>
      </div>

      <div
        role="group"
        aria-label={t("filter")}
        className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
      >
        {filters.map((f) => (
          <Chip
            key={f}
            pressed={filter === f}
            onClick={() => setFilter(f)}
            count={f === "all" && unread ? n : undefined}
          >
            {f === "all" ? t("all") : f === "unread" ? t("unreadChip") : t(`categories.${f}`)}
          </Chip>
        ))}
      </div>

      <div className="flex items-center justify-between md:hidden">
        <button type="button" className={linkButton} onClick={markAll} disabled={!unread}>
          <CheckCheck className="size-4" strokeWidth={1.8} aria-hidden />
          {t("markAll")}
        </button>
        <a href="#settings" className={linkButton}>
          <Settings className="size-4" strokeWidth={1.8} aria-hidden />
          {t("settings")}
        </a>
      </div>

      {isPending ? (
        <div className={cn(card, "flex flex-col gap-3 p-5 max-md:bg-transparent max-md:p-0")}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 max-md:h-18 max-md:rounded-[20px]" />
          ))}
        </div>
      ) : rows.length ? (
        <div className="flex flex-col gap-3">
          <div
            className={cn(
              card,
              "overflow-hidden max-md:flex max-md:flex-col max-md:gap-2 max-md:overflow-visible max-md:bg-transparent [&>div:first-child>a]:border-t-0",
            )}
          >
            <AnimatePresence initial={false}>
              {rows.map((notice) => (
                <motion.div
                  key={notice.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                >
                  <NoticeRow notice={notice} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          {hasNextPage && (
            <Button
              variant="white"
              className="self-center"
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
            >
              {t("more")}
            </Button>
          )}
        </div>
      ) : (
        <EmptyState
          icon={<BellOff strokeWidth={1.8} />}
          title={t("none")}
          text={filter === "all" ? t("emptyText") : t("noneText")}
          action={null}
        />
      )}

      <Preferences />
    </>
  );
}

const EMAIL: NoticeCategory[] = ["orders", "requests"];

/** In-app and email switches per category; Security is always on. */
function Preferences() {
  const t = useTranslations("Notices");
  const { data: prefs } = usePrefs();
  const setPref = useSetPref();

  const toggle = (kind: keyof NoticePrefs, category: NoticeCategory, on: boolean) =>
    setPref.mutate(
      { [kind]: { [category]: on } },
      { onError: () => notify.error(t("saveFailed")) },
    );

  const cell = (kind: keyof NoticePrefs, category: NoticeCategory) => {
    if (category === "security") return <span className="text-text-label">{t("alwaysOn")}</span>;
    if (kind === "email" && !EMAIL.includes(category)) {
      return <span className="text-text-label">{t("notSent")}</span>;
    }
    if (!prefs) return <Skeleton className="mx-auto h-8 w-13 rounded-full" />;
    const name = t(`rows.${category}.name`);
    return (
      <Switch
        className="mx-auto"
        checked={(prefs[kind] as Record<string, boolean>)[category] ?? false}
        onCheckedChange={(on) => toggle(kind, category, on)}
        aria-label={t(kind === "inApp" ? "inAppLabel" : "emailLabel", { category: name })}
      />
    );
  };

  return (
    <section id="settings" aria-labelledby="settings-title" className={cn(card, "overflow-hidden")}>
      <div className="px-5 py-4.5">
        <h2 id="settings-title" className="text-lg font-extrabold tracking-tight">
          {t("settingsTitle")}
        </h2>
        <p className="text-[13px] text-text-label">{t("settingsSub")}</p>
      </div>
      <table className="w-full table-fixed text-[13.5px]">
        <thead>
          <tr className="border-y border-line-card bg-page text-xs font-semibold text-text-label">
            <th scope="col" className="px-4 py-3 text-start max-md:px-5">
              {t("category")}
            </th>
            <th scope="col" className="w-[22%] px-2 py-3 text-center max-md:w-21">
              {t("inApp")}
            </th>
            <th scope="col" className="w-[22%] px-2 py-3 text-center max-md:w-21">
              {t("email")}
            </th>
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map((c) => (
            <tr key={c} className="border-b border-line-divider last:border-0">
              <th scope="row" className="px-4 py-3.5 text-start font-normal max-md:px-5">
                <span className="block text-sm font-semibold text-ink">{t(`rows.${c}.name`)}</span>
                <span className="block text-xs font-medium text-text-label">
                  {t(`rows.${c}.hint`)}
                </span>
              </th>
              <td className="px-2 py-3.5 text-center text-[12.5px]">{cell("inApp", c)}</td>
              <td className="px-2 py-3.5 text-center text-[12.5px]">{cell("email", c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
