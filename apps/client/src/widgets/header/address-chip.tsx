"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAddresses } from "@/modules/addresses/use-addresses";

// "Deliver to Home" at the end of the header's second row: the default address, linking to the
// Addresses page. Hidden for visitors and buyers without an address.
export function AddressChip() {
  const t = useTranslations("Addresses");
  const { data: addresses } = useAddresses();
  const main = addresses?.[0];
  if (!main) return null;
  return (
    <Link
      href="/account/addresses"
      className="ms-auto flex h-8 items-center gap-1.5 rounded-full bg-brand-tint px-3 text-[12.5px] font-semibold text-brand-deep transition-colors duration-(--duration-fast) hover:bg-brand-tint/70"
    >
      <MapPin className="size-3.5" strokeWidth={2} aria-hidden />
      {t("deliverTo", { label: t(`labels.${main.label}`) })}
    </Link>
  );
}
