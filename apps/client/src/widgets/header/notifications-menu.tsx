"use client";

import { ArrowRight, Bell, CheckCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { useMarkRead, useNotifications } from "@/modules/notifications/use-notifications";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";
import { Skeleton } from "@/ui/skeleton";
import { NoticeRow } from "@/widgets/notifications/notice-row";

const pill = "h-7.5 cursor-pointer rounded-full px-3 text-[12.5px] font-semibold";

// The header bell (A v2 · Home, notifications open): the five latest, All or Unread, Mark all as
// read and See all. Signed-in only.
export function NotificationsMenu() {
  const t = useTranslations("Notices");
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const { data, isPending } = useNotifications(filter, 5);
  const markRead = useMarkRead();
  if (!me) return null;

  const rows = data?.pages[0]?.notifications ?? [];
  const unread = data?.pages[0]?.unreadCount ?? 0;
  const n = formatNumber(unread, locale);
  const close = () => setOpen(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={t("bell", { count: unread, n })}
        className="relative flex size-11 cursor-pointer items-center justify-center rounded-md text-ink transition-colors duration-(--duration-fast) hover:bg-soft data-popup-open:bg-brand-tint data-popup-open:text-brand"
      >
        <Bell className="size-5.5" strokeWidth={1.8} aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute end-2.5 top-2.25 size-2 rounded-full bg-brand ring-2 ring-surface"
          />
        )}
      </PopoverTrigger>
      <PopoverContent sideOffset={10} className="w-100 overflow-hidden rounded-[18px] p-0">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
          <div>
            <PopoverTitle className="text-base font-bold">{t("title")}</PopoverTitle>
            <p className="mt-0.5 text-[12.5px] text-text-label">
              {unread ? t("unread", { n }) : t("caughtUp")}
            </p>
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markRead.mutate(undefined)}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-brand-tint px-2.5 text-[12.5px] font-semibold text-brand-deep"
            >
              <CheckCheck className="size-4" strokeWidth={1.8} aria-hidden />
              {t("markAll")}
            </button>
          )}
        </div>
        <div role="group" aria-label={t("filter")} className="flex gap-1.5 px-4 pb-3">
          {(["all", "unread"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(pill, filter === f ? "bg-ink text-surface" : "bg-soft text-text-body")}
            >
              {f === "all" ? t("all") : unread ? `${t("unreadChip")} · ${n}` : t("unreadChip")}
            </button>
          ))}
        </div>
        {isPending ? (
          <div className="flex flex-col gap-2 border-t border-line-divider p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : rows.length ? (
          rows.map((notice) => <NoticeRow key={notice.id} notice={notice} compact onOpen={close} />)
        ) : (
          <div className="flex flex-col items-center gap-2 border-t border-line-divider px-4 py-7 text-center">
            <span className="flex size-11 items-center justify-center rounded-[14px] bg-success-tint text-success-text">
              <CheckCheck className="size-5" strokeWidth={1.8} aria-hidden />
            </span>
            <b className="text-sm">{t("caughtUp")}</b>
            <span className="text-[12.5px] text-text-label">{t("emptyText")}</span>
          </div>
        )}
        <Link
          href="/account/notifications"
          onClick={close}
          className="flex h-12.5 items-center justify-center gap-1.5 border-t border-line-divider text-[13.5px] font-bold text-brand-text"
        >
          {t("seeAll")}
          <ArrowRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        </Link>
      </PopoverContent>
    </Popover>
  );
}
