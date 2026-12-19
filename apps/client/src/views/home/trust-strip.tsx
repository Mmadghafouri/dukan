import { MapPin, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { useTranslations } from "next-intl";

const points = [
  ["shipping", Truck],
  ["returns", RotateCcw],
  ["payments", ShieldCheck],
  ["tracking", MapPin],
] as const;

export function TrustStrip() {
  const t = useTranslations("Home");
  return (
    <ul className="grid grid-cols-2 gap-5 rounded-[20px] border border-line-card bg-surface px-6 py-4.5 max-md:hidden lg:grid-cols-4">
      {points.map(([key, Icon]) => (
        <li key={key} className="flex items-center gap-3">
          <span className="flex size-11 flex-none items-center justify-center rounded-md bg-brand-tint text-brand">
            <Icon className="size-5.5" strokeWidth={1.8} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="text-sm">{t(key)}</b>
            <span className="text-[12.5px] text-text-label">{t(`${key}Text`)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
