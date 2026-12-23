"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useAutoProcessing } from "@/modules/orders/use-orders";
import type { RequestStatus } from "@/modules/requests/use-requests";
import { formatNumber } from "@/i18n/format";

type Request = { status: RequestStatus; history: { status: RequestStatus; at: string }[] };

/**
 * Sent, In review, then Approved (or Rejected): done steps red with a check, like an order's
 * timeline. They move live: LiveUpdates refreshes the request when it is decided.
 */
export function RequestSteps({ request }: { request: Request }) {
  const t = useTranslations("Requests");
  const locale = useLocale() as Locale;
  const { data: auto } = useAutoProcessing();
  const decided = request.status !== "pending";
  const at = (s: RequestStatus) => request.history.find((h) => h.status === s)?.at;
  const time = (iso?: string) =>
    iso
      ? formatDate(iso, locale, {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";
  const steps = [
    { label: t("steps.sent"), done: true, time: time(at("pending")) },
    {
      label: t("steps.review"),
      done: true,
      time: decided
        ? time(at(request.status))
        : auto?.on
          ? t("about", { s: formatNumber(auto.seconds, locale) })
          : t("waitingAdmin"),
    },
    {
      label: request.status === "rejected" ? t("steps.rejected") : t("steps.approved"),
      done: decided,
      time: decided ? time(at(request.status)) : t("waiting"),
    },
  ];
  const reached = decided ? 3 : 2;

  return (
    <ol aria-label={t("progress")} className="grid grid-cols-3">
      {steps.map((step, i) => (
        <li key={i} className="relative flex flex-col gap-2 pe-2">
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className={cn(
                "absolute start-6.5 end-1 top-2.5 h-0.5 rounded-full transition-colors duration-(--duration-base)",
                i < reached - 1 ? "bg-brand" : "bg-line-control",
              )}
            />
          )}
          <span
            className={cn(
              "relative z-1 flex size-5.5 items-center justify-center rounded-full transition-colors duration-(--duration-base)",
              step.done ? "bg-brand text-surface" : "border-2 border-line-control bg-surface",
            )}
          >
            {step.done && <Check className="size-3" strokeWidth={3} aria-hidden />}
          </span>
          <span
            className={cn(
              "text-[13.5px] max-md:text-xs",
              step.done ? "text-ink" : "text-text-label",
              i === reached - 1 ? "font-extrabold" : "font-semibold",
            )}
          >
            {step.label}
            <span className="sr-only">{step.done ? `, ${t("done")}` : `, ${t("waiting")}`}</span>
          </span>
          <span className="text-xs text-text-label">{step.time}</span>
        </li>
      ))}
    </ol>
  );
}
