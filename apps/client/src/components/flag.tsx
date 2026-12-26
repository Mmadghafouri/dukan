import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

// Kurdistan sun: 21 rays around the centre (30, 20)
const sun = Array.from({ length: 42 }, (_, i) => {
  const r = i % 2 ? 4 : 8;
  const a = (i * Math.PI) / 21 - Math.PI / 2;
  return `${(30 + r * Math.cos(a)).toFixed(2)},${(20 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

// Flag colours are the flags' own, not design tokens.
const flags: Record<Locale, React.ReactNode> = {
  en: (
    <>
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
      <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="7" />
    </>
  ),
  fa: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="60" height="13.33" fill="#239F40" />
      <rect y="26.67" width="60" height="13.33" fill="#DA0000" />
      <circle cx="30" cy="20" r="4" fill="none" stroke="#DA0000" strokeWidth="1.6" />
    </>
  ),
  ar: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="60" height="13.33" fill="#CE1126" />
      <rect y="26.67" width="60" height="13.33" fill="#000" />
      <text x="30" y="23" fontSize="8" fontWeight="700" textAnchor="middle" fill="#007A3D">
        الله أكبر
      </text>
    </>
  ),
  ckb: (
    <>
      <rect width="60" height="40" fill="#fff" />
      <rect width="60" height="13.33" fill="#ED2024" />
      <rect y="26.67" width="60" height="13.33" fill="#278E43" />
      <polygon points={sun} fill="#FEBD11" />
    </>
  ),
};

export function Flag({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <svg
      viewBox="0 0 60 40"
      aria-hidden="true"
      className={cn(
        "h-4 w-6 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-line-control",
        className,
      )}
    >
      {flags[locale]}
    </svg>
  );
}
