"use client";

import { Briefcase, House, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { AddressForm } from "@/modules/addresses/address-form";
import { type Address, useAddressAction, useAddresses } from "@/modules/addresses/use-addresses";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";

export const labelIcons = { home: House, work: Briefcase, other: MapPin } as const;

const fade = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98 },
  transition: { duration: 0.2, ease: "easeOut" },
} as const;

/** The buyer's saved addresses (A v2 · Addresses, M-Addresses). */
export function AddressesView() {
  const t = useTranslations("Addresses");
  const locale = useLocale() as Locale;
  const { data: addresses, isPending } = useAddresses();
  const [form, setForm] = useState<{ open: boolean; address?: Address }>({ open: false });
  const count = addresses?.length ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("sub")}</p>
        </div>
        {addresses && (
          <span className="text-[12.5px] text-text-label tabular-nums md:hidden">
            {t("count", { count, n: formatNumber(count, locale) })}
          </span>
        )}
        <Button onClick={() => setForm({ open: true })} className="max-md:hidden">
          <Plus className="size-4.5" strokeWidth={2} aria-hidden />
          {t("add")}
        </Button>
      </div>

      {isPending ? (
        <div className="grid grid-cols-2 gap-3.5 max-md:grid-cols-1 max-md:gap-2.5">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-52 rounded-2xl max-md:rounded-3xl" />
          ))}
        </div>
      ) : count === 0 ? (
        <EmptyState
          icon={<MapPin strokeWidth={1.8} aria-hidden />}
          title={t("empty")}
          text={t("emptyText")}
          action={
            <Button onClick={() => setForm({ open: true })} className="max-md:hidden">
              {t("add")}
            </Button>
          }
          className="py-8 md:py-12"
        />
      ) : (
        <div className="grid grid-cols-2 gap-3.5 max-md:grid-cols-1 max-md:gap-2.5">
          <AnimatePresence initial={false}>
            {addresses!.map((a) => (
              <motion.div key={a.id} layout {...fade} className="flex">
                <AddressCard address={a} onEdit={() => setForm({ open: true, address: a })} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Button
        variant="ink"
        size="52"
        onClick={() => setForm({ open: true })}
        className="rounded-[16px] md:hidden"
      >
        <Plus className="size-4.5" strokeWidth={2} aria-hidden />
        {t("addNew")}
      </Button>

      <AddressForm
        open={form.open}
        address={form.address}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
      />
    </>
  );
}

function AddressCard({ address: a, onEdit }: { address: Address; onEdit: () => void }) {
  const t = useTranslations("Addresses");
  const act = useAddressAction();
  const Icon = labelIcons[a.label];
  const label = t(`labels.${a.label}`);
  const link =
    "flex h-11 cursor-pointer items-center gap-1.5 text-[13.5px] font-bold text-text-support hover:text-ink md:h-9.5";

  return (
    <section
      className={cn(
        "flex w-full flex-col gap-3 rounded-2xl border bg-surface p-4.5 max-md:rounded-3xl max-md:border-0 max-md:p-4",
        a.isDefault
          ? "border-ink max-md:ring-2 max-md:ring-ink max-md:ring-inset"
          : "border-line-card",
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-soft max-md:size-10 max-md:rounded-[12px] max-md:bg-brand-tint max-md:text-brand">
          <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
        </span>
        <b className="flex-1 text-[15px]">{label}</b>
        {a.isDefault && (
          <span className="rounded-full bg-ink px-2.5 py-1 text-[11.5px] font-bold text-surface">
            {t("default")}
          </span>
        )}
      </div>
      <p className="text-[13.5px] leading-[1.6] text-text-body max-md:leading-5">
        <span className="md:hidden">
          {a.fullName} · <bdi dir="ltr">{a.phone}</bdi>
        </span>
        <span className="max-md:hidden">{a.fullName}</span>
        <br />
        {[a.street, a.building].filter(Boolean).join(", ")}
        <br />
        {a.city}, {a.country}
        <span className="max-md:hidden">
          <br />
          <bdi dir="ltr">{a.phone}</bdi>
        </span>
      </p>
      <div className="mt-auto flex items-center gap-2 border-t border-line-divider pt-3 max-md:pt-2.5">
        {!a.isDefault && (
          <button
            type="button"
            onClick={() => act.mutate({ kind: "default", id: a.id })}
            className={cn(
              link,
              "text-brand-text hover:text-brand-deep md:order-last md:text-text-support",
            )}
          >
            {t("setDefault")}
          </button>
        )}
        <span className="flex-1 md:order-2" />
        <Button
          variant="white"
          size="44"
          onClick={onEdit}
          className="h-9.5 px-3.5 max-md:hidden md:order-first"
        >
          <Pencil className="size-4" strokeWidth={1.8} aria-hidden />
          {t("edit")}
        </Button>
        <Button
          variant="white"
          size="44"
          aria-label={t("deleteLabel", { label })}
          onClick={() => act.mutate({ kind: "delete", id: a.id })}
          className="h-9.5 px-3 text-error-text max-md:hidden md:order-1"
        >
          <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
        </Button>
        <button type="button" onClick={onEdit} className={cn(link, "md:hidden")}>
          <Pencil className="size-4" strokeWidth={1.8} aria-hidden />
          {t("edit")}
        </button>
        <button
          type="button"
          onClick={() => act.mutate({ kind: "delete", id: a.id })}
          className={cn(link, "md:hidden")}
        >
          <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
          {t("delete")}
        </button>
      </div>
    </section>
  );
}
