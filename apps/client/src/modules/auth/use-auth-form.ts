"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

type ApiError = { error?: { code?: string; fields?: Record<string, string> } } | undefined;

export const isEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

// Error codes the server sends (and the Google callback puts in ?error=) that have their own text
const knownCodes = new Set([
  "wrong_credentials",
  "blocked",
  "email_taken",
  "wrong_code",
  "code_expired",
  "too_many_attempts",
  "resend_wait",
  "rate_limited",
  "telegram_failed",
  "telegram_off",
  "telegram_not_linked",
  "google_off",
  "google_cancelled",
  "google_failed",
  "signed_out",
  "google_in_use",
  "telegram_in_use",
  "last_method",
  "wrong_password",
  "too_large",
  "not_an_image",
  "uploads_off",
]);

/** What Sign in and Forgot password share: the problems box, one request at a time, the resend wait. */
export function useAuthForm(initialError?: string | null) {
  const t = useTranslations("SignIn");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>(() =>
    initialError
      ? [t(knownCodes.has(initialError) ? `errors.${initialError}` : "errors.generic")]
      : [],
  );

  // Counts down to when a new code can be sent
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  function problemFor(err: ApiError) {
    const code = err?.error?.code ?? "";
    if (knownCodes.has(code)) return t(`errors.${code}`);
    const fields = err?.error?.fields ?? {};
    if (fields.password) return t("errors.weakPassword");
    if (fields.email) return t("errors.badEmail");
    if (fields.code) return t("errors.wrong_code");
    return t("errors.generic");
  }

  /** Runs a request once at a time; a thrown network error becomes the generic problem. */
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblems([]);
    try {
      await task();
    } catch {
      setProblems([t("errors.generic")]);
    } finally {
      setBusy(false);
    }
  }

  return { wait, setWait, busy, problems, setProblems, problemFor, run };
}
