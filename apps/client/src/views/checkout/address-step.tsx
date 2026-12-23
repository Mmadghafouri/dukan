"use client";

import { Check, Plus, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { AddressForm } from "@/modules/addresses/address-form";
import { addressLine } from "@/modules/addresses/use-addresses";
import { useMe } from "@/modules/auth/use-me";
import { AddEmail } from "@/modules/checkout/add-email";
import { chooseAddress, useChosenAddress } from "@/modules/checkout/use-checkout";
import { Button, buttonVariants } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import {
  barButton,
  card,
  CheckoutHead,
  Columns,
  MobileBar,
  NextArrow,
  pageClass,
  Summary,
  TrustCard,
  WithQuote,
} from "./parts";

/** Step 2 (A v2 · Address, M-Address, M-Address-New): pick a saved address or add one. */
export function AddressStep() {
  const t = useTranslations("CheckoutPage");
  const tl = useTranslations("Addresses");
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const { address, addresses, isPending } = useChosenAddress();
  const [adding, setAdding] = useState(false);
  // Checkout waits for an address and a confirmed email
  const blocked = !address || !me?.emailVerified;
  const label = address ? tl(`labels.${address.label}`) : "";

  const next = (className: string, text: React.ReactNode) =>
    blocked ? (
      <Button size="52" disabled className={cn(className, "cursor-default opacity-50")}>
        {text}
      </Button>
    ) : (
      <Link href="/checkout/review" className={className}>
        {text}
      </Link>
    );

  return (
    <main className={pageClass}>
      <CheckoutHead step="address" title={t("addressTitle")} sub={t("addressSub")} />
      <WithQuote>
        {(quote) => (
          <>
            <Columns
              aside={
                <>
                  <Summary
                    quote={quote}
                    action={next(
                      buttonVariants({ size: "52", className: "text-[15px]" }),
                      t("continueReview"),
                    )}
                    note={
                      address &&
                      t.rich("deliveringTo", { label: () => <b className="text-ink">{label}</b> })
                    }
                  />
                  <TrustCard />
                </>
              }
            >
              <AddEmail />
              <section
                aria-labelledby="saved-addresses"
                className={cn(card, "flex flex-col gap-3")}
              >
                <h2
                  id="saved-addresses"
                  className="text-base font-extrabold md:text-xl md:tracking-[-0.02em]"
                >
                  {t("saved")}
                </h2>
                {isPending ? (
                  [0, 1].map((i) => (
                    <Skeleton key={i} className="h-21 rounded-[16px] md:rounded-[14px]" />
                  ))
                ) : (
                  <div
                    role="radiogroup"
                    aria-label={t("saved")}
                    className="flex flex-col gap-2 md:gap-3"
                  >
                    {addresses?.length === 0 && (
                      <p className="text-[13.5px] text-text-label">{tl("emptyText")}</p>
                    )}
                    {addresses?.map((a) => {
                      const on = a.id === address?.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => chooseAddress(a.id)}
                          className={cn(
                            "flex w-full cursor-pointer items-start gap-3 rounded-[16px] p-3.5 text-start transition-[box-shadow,background-color] duration-(--duration-fast) md:gap-3.5 md:rounded-[14px] md:border md:bg-surface md:px-4.5 md:py-4",
                            on
                              ? "bg-brand-tint ring-2 ring-brand ring-inset md:border-brand md:bg-surface md:ring-1"
                              : "bg-page md:border-line-control",
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              "mt-0.5 flex size-5.5 flex-none items-center justify-center rounded-full md:size-4.5",
                              on
                                ? "bg-brand text-surface md:border-[6px] md:border-brand md:bg-surface"
                                : "border-2 border-line-strong",
                            )}
                          >
                            {on && <Check className="size-3.5 md:hidden" strokeWidth={3} />}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1 text-[13.5px] leading-4.75">
                            <b className="text-[14.5px]">{tl(`labels.${a.label}`)}</b>
                            <span className="text-text-body">{addressLine(a)}</span>
                            <span className="text-[12.5px] text-text-label">
                              {a.fullName} · <bdi dir="ltr">{a.phone}</bdi>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <Button
                  variant="white"
                  onClick={() => setAdding(true)}
                  className="self-start max-md:h-13 max-md:w-full max-md:rounded-[16px] max-md:bg-soft"
                >
                  <Plus className="size-4.5" strokeWidth={2} aria-hidden />
                  {tl("addNew")}
                </Button>
              </section>
              <div
                className={cn(
                  card,
                  "flex items-center gap-2.5 py-3.5 text-[13px] text-text-body md:hidden",
                )}
              >
                <Truck className="size-4.5 flex-none text-ink" strokeWidth={1.8} aria-hidden />
                {t("packagesFrom", {
                  count: quote.packages.length,
                  n: formatNumber(quote.packages.length, locale),
                })}
              </div>
            </Columns>
            <MobileBar
              label={address ? t("deliveringToShort", { label }) : t("pickAddress")}
              cents={quote.totalCents}
            >
              {next(
                barButton,
                <>
                  {t("continue")}
                  <NextArrow />
                </>,
              )}
            </MobileBar>
          </>
        )}
      </WithQuote>
      <AddressForm
        open={adding}
        onOpenChange={setAdding}
        saveText={t("saveDeliver")}
        onSaved={(a) => chooseAddress(a.id)}
      />
    </main>
  );
}
