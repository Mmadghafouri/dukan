"use client";

import { useRef } from "react";

const LENGTH = 6;

/** Keeps only digits, turning Persian (۰–۹) and Arabic-Indic (٠–٩) digits into 0–9. */
export function toLatinDigits(text: string) {
  return text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
}

// Six boxes for an emailed code. Focus selects the digit, so typing replaces it and moves on;
// Backspace on an empty box moves back; pasting fills them all. The value is up to 6 digits.
export function CodeInput({
  value,
  onChange,
  label,
  invalid,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  label: (index: number) => string;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => boxes.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus();

  function type(i: number, typed: string) {
    const digits = toLatinDigits(typed);
    // A paste (or autofill) of several digits fills from this box onwards
    const next = (value.slice(0, i) + digits + value.slice(i + digits.length)).slice(0, LENGTH);
    onChange(digits ? next : value.slice(0, i) + value.slice(i + 1));
    if (digits) focus(i + digits.length);
  }

  return (
    // Codes read left to right in every language
    <div dir="ltr" className="flex justify-between gap-2">
      {Array.from({ length: LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          value={value[i] ?? ""}
          onChange={(e) => type(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !value[i]) focus(i - 1);
            if (e.key === "ArrowLeft") focus(i - 1);
            if (e.key === "ArrowRight") focus(i + 1);
          }}
          onFocus={(e) => e.target.select()}
          autoFocus={autoFocus && i === 0}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={label(i + 1)}
          aria-invalid={invalid || undefined}
          className="h-14.5 w-full max-w-13 min-w-0 rounded-sm border border-line-control bg-surface text-center text-[22px] font-extrabold text-ink tabular-nums transition-colors duration-(--duration-fast) ease-out outline-none focus-visible:border-ink aria-invalid:border-brand max-md:rounded-lg max-md:border-transparent max-md:bg-page"
        />
      ))}
    </div>
  );
}
