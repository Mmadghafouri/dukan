"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/ui/input";

/** 0 empty, 1 under 8, 2 OK, 3 adds a digit, 4 also a symbol and a capital (A v2 · Sign in). */
export function passwordScore(password: string) {
  if (password.length < 8) return password ? 1 : 0;
  return (
    2 +
    Number(/\d/.test(password)) +
    Number(/[^A-Za-z0-9]/.test(password) && /[A-Z]/.test(password))
  );
}

// Password box with a show/hide eye at its end
export function PasswordInput(props: Omit<React.ComponentProps<typeof Input>, "type">) {
  const t = useTranslations("SignIn");
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <span className="relative block">
      <Input
        {...props}
        type={shown ? "text" : "password"}
        className={cn("pe-12", props.className)}
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? t("hidePassword") : t("showPassword")}
        className="absolute end-1.5 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-text-label hover:text-ink"
      >
        <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
      </button>
    </span>
  );
}

const barColors = ["", "bg-error-text", "bg-amber-text", "bg-navy", "bg-success-text"];

// Four bars that fill and change colour as the password gets stronger, with a word after them
export function PasswordStrength({ password, id }: { password: string; id?: string }) {
  const t = useTranslations("SignIn");
  const score = passwordScore(password);
  return (
    <span id={id} className="flex items-center gap-1.5 text-[13px] font-medium" aria-live="polite">
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "h-1 flex-1 rounded-full bg-line-control transition-colors duration-(--duration-base) ease-out",
            i <= score && barColors[score],
          )}
        />
      ))}
      <span className="ms-1.5 shrink-0 text-text-label">{t(`strength${score}`)}</span>
    </span>
  );
}
