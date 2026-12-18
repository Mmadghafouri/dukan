"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Mail, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { useEffect, useState } from "react";
import { GoogleIcon, TelegramIcon } from "@/components/brand-icons";
import { Logo } from "@/components/logo";
import { formatNumber } from "@/i18n/format";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PasswordInput, PasswordStrength } from "@/modules/auth/password-field";
import { useMe } from "@/modules/auth/use-me";
import { Button } from "@/ui/button";
import { CodeInput } from "@/ui/code-input";
import { Field, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { LanguageMenu } from "@/widgets/header/language-menu";

type Mode = "in" | "up" | "verify" | "code";
type ApiError = { error?: { code?: string; fields?: Record<string, string> } } | undefined;
type TelegramUser = { id: number; first_name: string; auth_date: number; hash: string };

declare global {
  interface Window {
    // Legacy Login Widget script: opens Telegram's popup and calls back with the signed user data
    Telegram?: {
      Login: { auth: (o: { bot_id: string }, cb: (user: TelegramUser | false) => void) => void };
    };
  }
}

const TELEGRAM_BOT_ID = process.env.NEXT_PUBLIC_TELEGRAM_BOT_ID;
const isEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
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
  "google_off",
  "google_cancelled",
  "google_failed",
  "signed_out",
]);

/** Only paths on this site, so `next` can't send people to another one. */
function safeNext(next: string | null) {
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function SignInView() {
  const t = useTranslations("SignIn");
  const locale = useLocale() as Locale;
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const next = safeNext(params.get("next"));

  const [mode, setMode] = useState<Mode>("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>(() => {
    const error = params.get("error");
    return error ? [t(knownCodes.has(error) ? `errors.${error}` : "errors.generic")] : [];
  });

  // Signed in (on arrival, or by Google, Telegram or a form): go on, except while confirming the email
  useEffect(() => {
    if (me && mode !== "verify") router.replace(next);
  }, [me, mode, next, router]);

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

  function switchMode(to: Mode) {
    setMode(to);
    setProblems([]);
    setCode("");
    setCodeSent(false);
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

  async function sendCode() {
    const { error, response } =
      mode === "verify"
        ? await api.POST("/api/auth/email/send")
        : await api.POST("/api/auth/code/send", { body: { email } });
    if (response.status === 429 && error?.error.code === "resend_wait") {
      setWait(Number(response.headers.get("Retry-After")) || 60);
      setCodeSent(true);
      return;
    }
    if (error) return setProblems([problemFor(error)]);
    setCodeSent(true);
    setWait(60);
    setCode("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing: string[] = [];
    if (mode === "up" && !name.trim()) missing.push(t("errors.enterName"));
    if (mode !== "verify" && !isEmail(email)) missing.push(t("errors.badEmail"));
    if (mode === "in" && !password) missing.push(t("errors.enterPassword"));
    if (mode === "up" && password.length < 8) missing.push(t("errors.shortPassword"));
    if ((mode === "verify" || (mode === "code" && codeSent)) && code.length < 6) {
      missing.push(t("errors.enterCode"));
    }
    if (missing.length) return setProblems(missing);

    run(async () => {
      if (mode === "in") {
        const { data, error } = await api.POST("/api/auth/signin", { body: { email, password } });
        if (error) return setProblems([problemFor(error)]);
        queryClient.setQueryData(["me"], data.user);
      } else if (mode === "up") {
        const body = { name, email, password };
        const { data, error } = await api.POST("/api/auth/signup", { body });
        if (error) return setProblems([problemFor(error)]);
        // Signed in now; the email still needs its code (asked for again before checkout)
        setMode("verify");
        queryClient.setQueryData(["me"], data.user);
        setCodeSent(true);
        setWait(60);
        // Not awaited: sending the email can take many seconds, and the boxes are ready now
        void api.POST("/api/auth/email/send");
      } else if (mode === "verify") {
        const { data, error } = await api.POST("/api/auth/email/verify", { body: { code } });
        if (error) return setProblems([problemFor(error)]);
        queryClient.setQueryData(["me"], data.user);
        router.replace(next);
      } else if (!codeSent) {
        await sendCode();
      } else {
        const { data, error } = await api.POST("/api/auth/code/verify", { body: { email, code } });
        if (error) return setProblems([problemFor(error)]);
        queryClient.setQueryData(["me"], data.user);
      }
    });
  }

  function telegram() {
    const login = window.Telegram?.Login;
    if (!TELEGRAM_BOT_ID || !login) return setProblems([t("errors.telegram_off")]);
    // Opened straight from the click, or the browser blocks the popup
    login.auth({ bot_id: TELEGRAM_BOT_ID }, (user) => {
      if (!user) return;
      run(async () => {
        const { data, error } = await api.POST("/api/auth/telegram", { body: user });
        if (error) return setProblems([problemFor(error)]);
        queryClient.setQueryData(["me"], data.user);
      });
    });
  }

  const titles: Record<Mode, [string, string]> = {
    in: [t("welcome"), t("welcomeSub")],
    up: [t("create"), t("createSub")],
    verify: [t("create"), t("verifySub")],
    code: [t("codeTitle"), t("codeSub")],
  };
  const showCode = mode === "verify" || codeSent;
  const cta = {
    in: t("signIn"),
    up: t("createAccount"),
    verify: t("verifyContinue"),
    code: codeSent ? t("signIn") : t("sendCode"),
  }[mode];

  const providers = (
    <div className="grid gap-2 md:grid-cols-2 md:gap-2.5">
      {/* A full page load: the server sends the browser on to Google and back */}
      <form action="/api/auth/google" className="grid">
        <Button
          type="submit"
          variant="white"
          size="48"
          className="max-md:h-13 max-md:text-[15px] max-md:font-bold"
        >
          <GoogleIcon className="size-5 md:size-4.5" />
          <span className="md:hidden">{t("continueWith", { provider: "Google" })}</span>
          <span className="max-md:hidden">Google</span>
        </Button>
      </form>
      <Button
        variant="white"
        size="48"
        className="max-md:h-13 max-md:text-[15px] max-md:font-bold"
        onClick={telegram}
      >
        <TelegramIcon className="size-5 md:size-4.5" />
        <span className="md:hidden">{t("continueWith", { provider: "Telegram" })}</span>
        <span className="max-md:hidden">Telegram</span>
      </Button>
    </div>
  );

  return (
    <main className="relative flex flex-1 flex-col overflow-hidden bg-page px-5 pt-4 pb-8 md:px-10 md:py-7">
      {TELEGRAM_BOT_ID && (
        <Script src="https://telegram.org/js/telegram-widget.js?22" strategy="lazyOnload" />
      )}
      {/* Faint square grid that fades out towards the edges (desktop frame) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 max-md:hidden"
        style={{
          backgroundImage:
            "linear-gradient(to right, color-mix(in srgb, var(--color-ink) 7%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 7%, transparent) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          backgroundPosition: "center",
          maskImage: "radial-gradient(ellipse 70% 65% at 50% 48%, black 35%, transparent 90%)",
        }}
      />

      <div className="relative flex items-center justify-between gap-4">
        <Link
          href="/"
          aria-label={t("close")}
          className="flex size-11 items-center justify-center rounded-full bg-surface md:hidden"
        >
          <X className="size-5" strokeWidth={2} aria-hidden />
        </Link>
        <Link href="/" aria-label={t("home")} className="max-md:hidden">
          <Logo />
        </Link>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2 text-[13.5px] font-semibold text-text-support hover:text-brand max-md:hidden"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
            {t("backToStore")}
          </Link>
          <LanguageMenu />
        </div>
      </div>

      <div className="relative flex flex-1 items-start justify-center pt-2 md:items-center md:py-12">
        <div className="flex w-full max-w-120 flex-col gap-4 md:gap-6 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-10">
          <div className="flex flex-col max-md:items-center max-md:gap-2.5 max-md:pt-2 max-md:text-center">
            <Link href="/" tabIndex={-1} aria-hidden className="md:hidden">
              <Logo mark />
            </Link>
            <h1 className="text-2xl font-extrabold tracking-[-0.02em] md:text-[30px] md:tracking-[-0.03em]">
              {titles[mode][0]}
            </h1>
            <p className="text-sm text-text-label md:mt-2 md:text-[14.5px]">{titles[mode][1]}</p>
          </div>

          {(mode === "in" || mode === "up") && (
            <Segmented
              aria-label={t("account")}
              value={mode}
              onValueChange={(v) => switchMode(v as Mode)}
              options={[
                { value: "in", label: t("signIn") },
                { value: "up", label: t("createAccount") },
              ]}
            />
          )}

          <form
            noValidate
            onSubmit={submit}
            className="flex flex-col gap-4 max-md:gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4"
          >
            {(mode === "verify" || mode === "code") && (
              <>
                {mode === "code" && (
                  <button
                    type="button"
                    onClick={() => (codeSent ? setCodeSent(false) : switchMode("in"))}
                    className="flex min-h-10 cursor-pointer items-center gap-1.5 self-start text-[13px] font-semibold text-text-label hover:text-ink"
                  >
                    <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
                    {t("back")}
                  </button>
                )}
                <div>
                  <h2 className="text-[22px] font-extrabold tracking-[-0.02em]">
                    {showCode ? t(mode === "verify" ? "checkEmail" : "enterCode") : t("codeTitle")}
                  </h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-support">
                    {showCode
                      ? t.rich("codeSent", {
                          email: () => (
                            <bdi dir="ltr" className="font-semibold text-ink">
                              {mode === "verify" ? (me?.email ?? email) : email}
                            </bdi>
                          ),
                        })
                      : t("codeAsk")}
                  </p>
                </div>
              </>
            )}

            {mode === "up" && (
              <Field>
                <Label htmlFor="si-name">{t("fullName")}</Label>
                <Input
                  id="si-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder={t("namePlaceholder")}
                />
              </Field>
            )}

            {(mode === "in" || mode === "up" || (mode === "code" && !codeSent)) && (
              <Field>
                <Label htmlFor="si-email">{t("email")}</Label>
                <Input
                  id="si-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                />
              </Field>
            )}

            {(mode === "in" || mode === "up") && (
              <Field>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="si-password">{t("password")}</Label>
                  {mode === "in" && (
                    <Link
                      href="/forgot-password"
                      className="text-[13px] font-semibold text-text-label hover:text-ink max-md:font-bold max-md:text-brand"
                    >
                      {t("forgot")}
                    </Link>
                  )}
                </div>
                <PasswordInput
                  id="si-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "in" ? "current-password" : "new-password"}
                  placeholder={
                    mode === "in" ? t("passwordPlaceholder") : t("newPasswordPlaceholder")
                  }
                  aria-describedby={mode === "up" ? "si-strength" : undefined}
                />
                {mode === "up" && <PasswordStrength id="si-strength" password={password} />}
              </Field>
            )}

            {showCode && (
              <>
                <CodeInput
                  value={code}
                  onChange={setCode}
                  label={(i) => t("digit", { n: formatNumber(i, locale) })}
                />
                <span className="text-[12.5px] text-text-label">
                  {t("expires")} ·{" "}
                  {wait > 0 ? (
                    t("resendIn", { seconds: formatNumber(wait, locale) })
                  ) : (
                    <button
                      type="button"
                      onClick={() => run(sendCode)}
                      className="cursor-pointer font-bold text-ink underline"
                    >
                      {t("resend")}
                    </button>
                  )}
                </span>
              </>
            )}

            <ProblemsBox problems={problems} />
            <Button
              type="submit"
              size="52"
              aria-busy={busy}
              className="mt-1 aria-busy:cursor-wait aria-busy:opacity-70 md:h-12.5 md:text-[15px]"
            >
              {cta}
            </Button>
          </form>

          {(mode === "in" || mode === "up") && (
            <>
              <div className="flex items-center gap-3 text-[12.5px] text-text-label">
                <span className="h-px flex-1 bg-line-card max-md:bg-line-control" />
                {t("or")}
                <span className="h-px flex-1 bg-line-card max-md:bg-line-control" />
              </div>
              <div className="flex flex-col gap-2 md:gap-2.5">
                {mode === "in" && (
                  <Button
                    variant="white"
                    size="48"
                    className="max-md:h-13 max-md:text-[15px] max-md:font-bold"
                    onClick={() => switchMode("code")}
                  >
                    <Mail className="size-5 md:size-4.5" strokeWidth={1.8} aria-hidden />
                    {t("emailCode")}
                  </Button>
                )}
                {providers}
              </div>
              <p
                className={cn(
                  "text-center text-xs leading-normal text-text-label",
                  mode === "in" && "md:hidden",
                )}
              >
                {t.rich("terms", {
                  terms: (chunks) => (
                    <Link href="/about" className="font-bold text-ink underline md:font-normal">
                      {chunks}
                    </Link>
                  ),
                  privacy: (chunks) => (
                    <Link href="/about" className="font-bold text-ink underline md:font-normal">
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
            </>
          )}
        </div>
      </div>

      <nav className="relative flex justify-center gap-5 text-[12.5px] text-text-label max-md:hidden">
        <Link href="/about" className="hover:text-brand">
          {t("termsLink")}
        </Link>
        <Link href="/about" className="hover:text-brand">
          {t("privacyLink")}
        </Link>
        <Link href="/about" className="hover:text-brand">
          {t("help")}
        </Link>
      </nav>
    </main>
  );
}
