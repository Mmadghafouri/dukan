"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  categoryLook,
  type Notice,
  useMarkRead,
  useNoticeText,
} from "@/modules/notifications/use-notifications";

/**
 * One notification: category tile, the title (bold while unread), then its category and time
 * (desktop) or its line of detail with the time beside the title (mobile, M-Notifications).
 * Opening it marks it read.
 */
export function NoticeRow({
  notice,
  compact = false,
  onOpen,
}: {
  notice: Notice;
  /** The header dropdown: always the desktop layout, a little smaller */
  compact?: boolean;
  onOpen?: () => void;
}) {
  const t = useTranslations("Notices");
  const word = useNoticeText();
  const markRead = useMarkRead();
  const { title, text, when } = word(notice);
  const { Icon, tile } = categoryLook[notice.category];
  const unread = !notice.read;
  const mobile = !compact;

  return (
    <Link
      href={notice.link}
      onClick={() => {
        if (unread) markRead.mutate(notice.id);
        onOpen?.();
      }}
      className={cn(
        "flex items-center gap-3.5 border-t border-line-divider px-5 py-3.5 text-ink transition-colors duration-(--duration-fast) hover:bg-page",
        unread && "bg-brand-tint/40",
        compact && "gap-3 px-4 py-3",
        mobile &&
          "max-md:items-start max-md:gap-3 max-md:rounded-[20px] max-md:border-0 max-md:p-3.5 max-md:hover:bg-surface",
        mobile && (unread ? "max-md:bg-surface" : "max-md:bg-surface/60"),
      )}
    >
      <span
        className={cn(
          "flex size-9.5 flex-none items-center justify-center rounded-[12px]",
          mobile && "max-md:size-10 max-md:rounded-[14px]",
          tile,
        )}
      >
        <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={cn(
              "block text-sm leading-snug",
              compact && "text-[13.5px]",
              unread ? "font-bold" : "font-medium",
              mobile && "max-md:font-bold",
            )}
          >
            {title}
          </span>
          {mobile && (
            <span className="text-[11.5px] whitespace-nowrap text-text-label md:hidden">
              {when}
            </span>
          )}
        </span>
        <span className={cn("mt-0.75 block text-xs text-text-label", mobile && "max-md:hidden")}>
          {t(`categories.${notice.category}`)} · {when}
        </span>
        {mobile && (
          <span className="mt-0.5 block text-[13px] leading-[18px] text-text-label md:hidden">
            {text}
          </span>
        )}
      </span>
      <span
        role={unread ? "img" : undefined}
        aria-label={unread ? t("unreadDot") : undefined}
        className={cn(
          "size-2.25 flex-none rounded-full",
          unread ? "bg-brand" : "bg-transparent",
          mobile && "max-md:mt-1.5 max-md:size-2",
        )}
      />
    </Link>
  );
}
