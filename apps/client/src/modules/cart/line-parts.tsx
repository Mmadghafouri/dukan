"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import type { CartLine } from "./use-cart";

/** "New", or "Used · Good". */
export function useConditionLabel() {
  const tp = useTranslations("Product");
  const t = useTranslations("ProductPage");
  return ({ grade }: Pick<CartLine, "grade">) =>
    grade ? t("usedGrade", { grade: tp(`grades.${grade}`) }) : tp("grades.new");
}

/** Checkout needs an account: a guest signs in first and comes back to the Address step. */
export function useCheckoutHref() {
  const { data: me } = useMe();
  const address = "/checkout/address";
  return me ? address : `/signin?next=${encodeURIComponent(address)}`;
}

/** The line's picture on the page grey. */
export function LineImage({ line, className }: { line: { image?: string }; className?: string }) {
  return (
    <span
      className={cn(
        "flex flex-none items-center justify-center overflow-hidden rounded-md bg-page",
        className,
      )}
    >
      {line.image && (
        // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
        <img src={line.image} alt="" className="size-full object-contain p-1" />
      )}
    </span>
  );
}
