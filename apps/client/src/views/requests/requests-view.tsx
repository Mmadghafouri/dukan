"use client";

import { Hourglass, Info, Send, ShieldCheck, Store } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { useCategories } from "@/modules/catalog/use-catalog";
import { useAutoProcessing } from "@/modules/orders/use-orders";
import {
  type ApiError,
  type RequestStatus,
  useAdminRequest,
  useSellerRequest,
  useSendAdminRequest,
} from "@/modules/requests/use-requests";
import { Button, buttonVariants } from "@/ui/button";
import { FieldCounter, ProblemsBox } from "@/ui/field";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";
import { RequestSteps } from "./request-steps";

const card =
  "flex flex-col gap-4 rounded-2xl border border-line-card bg-surface p-5 max-md:gap-3 max-md:rounded-3xl max-md:border-0 max-md:p-4";
const box = "rounded-md bg-page px-3.5 py-3 text-[13.5px] max-md:rounded-lg";
const footer =
  "flex gap-2 border-t border-line-divider pt-3.5 max-md:border-0 max-md:pt-0 max-md:[&>*]:flex-1";
const MIN = 20;
const MAX = 300;

/** Become an admin and Become a seller, each with its live status (A v2 · Requests, M-Requests). */
export function RequestsView() {
  const t = useTranslations("Requests");
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("sub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("oneOpen")}</span>
      </div>
      <AdminCard />
      <SellerCard />
    </>
  );
}

function Head({
  icon,
  tone,
  title,
  sub,
  status,
}: {
  icon: React.ReactNode;
  tone: "grey" | "red" | "navy";
  title: string;
  sub: string;
  status: RequestStatus | "notSent";
}) {
  const t = useTranslations("Requests");
  return (
    <div className="flex items-center gap-3">
      <span
        className={cn(
          "flex size-10 flex-none items-center justify-center rounded-md max-md:size-11 max-md:rounded-lg",
          tone === "red" && "bg-brand-tint text-brand",
          tone === "navy" && "bg-navy-tint text-navy-text",
          tone === "grey" && "bg-soft text-ink",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-base max-md:text-[15.5px]">{title}</b>
        <span className="text-[12.5px] text-text-label">{sub}</span>
      </span>
      <StatusPill status={status}>{t(`status.${status}`)}</StatusPill>
    </div>
  );
}

/** The note under an open request: approved on its own soon, or waiting for an admin. */
function AutoNote({ what }: { what: "admin" | "seller" }) {
  const t = useTranslations("Requests");
  const locale = useLocale() as Locale;
  const { data: auto } = useAutoProcessing();
  if (!auto) return null;
  return (
    <p className={cn(box, "flex items-start gap-2.5 text-text-body")}>
      {auto.on ? (
        <Info className="mt-0.5 size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
      ) : (
        <Hourglass className="mt-0.5 size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
      )}
      {auto.on
        ? t(`${what}.noteAuto`, { s: formatNumber(auto.seconds, locale) })
        : t(`${what}.noteOff`)}
    </p>
  );
}

function AdminCard() {
  const t = useTranslations("Requests");
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const { data: request, isPending } = useAdminRequest();
  const send = useSendAdminRequest();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  if (!me || isPending) return <Skeleton className="h-64 rounded-2xl max-md:rounded-3xl" />;

  const admin = me.roles.includes("superadmin");
  const open = request?.status === "pending";
  // A rejected request (or none) shows the form again; one open request at a time.
  const showForm = !admin && !open;
  const status: RequestStatus | "notSent" = admin
    ? "approved"
    : open
      ? "pending"
      : (request?.status ?? "notSent");
  const sub = admin
    ? t("admin.subAdmin")
    : open
      ? t("subSent", { date: formatDate(request.createdAt, locale) })
      : t("admin.subNew");

  function submit() {
    const text = reason.trim();
    if (text.length < MIN || text.length > MAX) return setProblem(t("admin.reasonShort"));
    setProblem(null);
    send.mutate(text, {
      onSuccess: () => {
        setReason("");
        notify.success(t("sent"));
      },
      onError: (err) => setProblem((err as ApiError).error?.message ?? t("failed")),
    });
  }

  return (
    <article aria-labelledby="admin-request" className={card}>
      <Head
        icon={<ShieldCheck className="size-5" strokeWidth={1.8} aria-hidden />}
        tone="navy"
        title={t("admin.title")}
        sub={sub}
        status={status}
      />
      <h2 id="admin-request" className="sr-only">
        {t("admin.title")}
      </h2>

      {request && request.status !== "rejected" && <RequestSteps request={request} />}
      {request?.status === "rejected" && request.rejectReason && (
        <ProblemsBox problems={[t("rejected", { reason: request.rejectReason })]} />
      )}
      {open && <AutoNote what="admin" />}

      {showForm && (
        <div className="flex flex-col gap-3.5">
          <ul className="grid grid-cols-3 gap-2.5 max-md:grid-cols-1 max-md:gap-1.5">
            {(["review", "orders", "requests"] as const).map((k) => (
              <li
                key={k}
                className="flex flex-col gap-1 rounded-md bg-page px-3.5 py-3 max-md:flex-row max-md:items-center max-md:gap-2 max-md:bg-transparent max-md:p-0"
              >
                <b className="text-[13.5px] max-md:font-normal max-md:text-text-body">
                  {t(`admin.perks.${k}`)}
                </b>
                <span className="text-[12.5px] leading-snug text-text-label max-md:hidden">
                  {t(`admin.perks.${k}Text`)}
                </span>
              </li>
            ))}
          </ul>
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
            {t("admin.reason")}
            <Textarea
              value={reason}
              maxLength={MAX}
              aria-invalid={!!problem}
              onChange={(e) => {
                setReason(e.target.value);
                setProblem(null);
              }}
              placeholder={t("admin.reasonPlaceholder")}
              className="font-normal"
            />
          </label>
          <FieldCounter value={reason} max={MAX} className="-mt-2" />
          {problem && <ProblemsBox problems={[problem]} />}
          <AutoNote what="admin" />
        </div>
      )}

      <div className={footer}>
        {showForm && (
          <Button onClick={submit} aria-busy={send.isPending} size="46" className="max-md:h-13">
            <Send className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
            {t("send")}
          </Button>
        )}
        {admin && (
          <Link
            href="/admin"
            className={buttonVariants({ variant: "ink", className: "max-md:h-11" })}
          >
            {t("admin.openAdmin")}
          </Link>
        )}
        {open && <span className="text-[13px] text-text-label">{t("admin.youllKnow")}</span>}
      </div>
    </article>
  );
}

function SellerCard() {
  const t = useTranslations("Requests");
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const { data: request, isPending } = useSellerRequest();
  const { data: tree } = useCategories();
  if (!me || isPending) return <Skeleton className="h-56 rounded-2xl max-md:rounded-3xl" />;

  const seller = me.roles.includes("seller");
  const status: RequestStatus | "notSent" = seller ? "approved" : (request?.status ?? "notSent");
  const names = new Map((tree ?? []).map((c) => [c.slug, c.name]));
  const sub = request
    ? t("subSent", { date: formatDate(request.createdAt, locale) })
    : seller
      ? t("seller.subOpen")
      : t("seller.subNew");

  return (
    <article aria-labelledby="seller-request" className={card}>
      <Head
        icon={<Store className="size-5" strokeWidth={1.8} aria-hidden />}
        tone="red"
        title={t("seller.title")}
        sub={sub}
        status={status}
      />
      <h2 id="seller-request" className="sr-only">
        {t("seller.title")}
      </h2>
      {request && request.status !== "rejected" && <RequestSteps request={request} />}
      {request?.status === "rejected" && request.rejectReason && (
        <ProblemsBox problems={[t("rejected", { reason: request.rejectReason })]} />
      )}
      {request?.status === "pending" && <AutoNote what="seller" />}
      {request && request.status !== "rejected" && (
        <dl className="grid grid-cols-3 gap-x-5 gap-y-3 rounded-md bg-page px-4 py-3.5 text-[13.5px] max-md:grid-cols-2 max-md:rounded-lg max-md:px-3 max-md:text-[13px]">
          {[
            [t("seller.storeName"), request.name],
            [t("seller.fee"), t("seller.feeValue")],
            [t("seller.categories"), request.categories.map((s) => names.get(s) ?? s).join(", ")],
            [t("seller.email"), <bdi key="e">{request.email}</bdi>],
            [
              t("seller.phone"),
              <bdi key="p" dir="ltr">
                {request.phone}
              </bdi>,
            ],
            [
              t("seller.location"),
              t("seller.locationValue", {
                city: request.city,
                country: t(`countries.${request.country}`),
              }),
            ],
          ].map(([label, value], i) => (
            <div key={i} className={cn("min-w-0", i >= 3 && i < 5 && "max-md:hidden")}>
              <dt className="text-xs text-text-label">{label}</dt>
              <dd className="truncate font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(seller || request?.status !== "pending") && (
        <div className={footer}>
          {seller ? (
            <Link href="/seller/dashboard" className={buttonVariants({ className: "max-md:h-11" })}>
              <Store className="size-4" strokeWidth={1.8} aria-hidden />
              {t("seller.openSeller")}
            </Link>
          ) : (
            <Link href="/account/sell" className={buttonVariants({ className: "max-md:h-13" })}>
              {request?.status === "rejected" ? t("seller.again") : t("seller.start")}
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
