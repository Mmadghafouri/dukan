"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Lock } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PasswordInput, PasswordStrength } from "@/modules/auth/password-field";
import { isEmail, useAuthForm } from "@/modules/auth/use-auth-form";
import { Button, buttonVariants } from "@/ui/button";
import { CodeInput } from "@/ui/code-input";
import { Field, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { AuthShell } from "@/widgets/auth-shell/auth-shell";

type Step = "email" | "code" | "password" | "done";
const steps: Step[] = ["email", "code", "password"];
const codeProblems = ["wrong_code", "code_expired", "too_many_attempts"];

export function ForgotPasswordView() {
  const t = useTranslations("ForgotPassword");
  const ts = useTranslations("SignIn");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { wait, setWait, busy, problems, setProblems, problemFor, run } = useAuthForm();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  // The field the last check found wrong: red, and pointing at the problems box (as on Sign in)
  type FieldName = "email" | "password" | "repeat";
  const [bad, setBad] = useState<FieldName | null>(null);
  const flag = (field: FieldName, problem: string) => {
    setBad(field);
    setProblems([problem]);
  };
  const mark = (field: FieldName) =>
    bad === field ? { "aria-invalid": true, "aria-describedby": "fp-problems" } : {};
  const stepNumber = steps.indexOf(step) + 1;

  function goTo(to: Step) {
    setStep(to);
    setProblems([]);
    setBad(null);
  }

  function back() {
    if (busy) return;
    if (step === "email") router.push("/signin");
    else goTo(steps[stepNumber - 2]);
  }

  async function sendCode() {
    const { error, response } = await api.POST("/api/auth/password/forgot", { body: { email } });
    // A code went out under a minute ago and still works
    if (response.status === 429 && error?.error.code === "resend_wait") {
      setWait(Number(response.headers.get("Retry-After")) || 60);
      return setStep("code");
    }
    if (error) return setProblems([problemFor(error)]);
    setCode("");
    setWait(60);
    setStep("code");
  }

  async function save() {
    const body = { email, code, password };
    const { data, error } = await api.POST("/api/auth/password/reset", { body });
    if (error) {
      // The server checks the code together with the new password, so a wrong one goes back a step
      if (codeProblems.includes(error.error.code)) {
        setCode("");
        setStep("code");
      }
      return setProblems([problemFor(error)]);
    }
    queryClient.setQueryData(["me"], data.user);
    setStep("done");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === "email") {
      if (!isEmail(email)) return flag("email", ts("errors.badEmail"));
      run(sendCode);
    } else if (step === "code") {
      if (code.length < 6) return setProblems([ts("errors.enterCode")]);
      goTo("password");
    } else {
      if (password.length < 8) return flag("password", ts("errors.shortPassword"));
      if (password !== repeat) return flag("repeat", t("mismatch"));
      run(save);
    }
  }

  const resend =
    wait > 0 ? (
      ts("resendIn", { seconds: formatNumber(wait, locale) })
    ) : (
      <button
        type="button"
        onClick={() => run(sendCode)}
        className="min-h-11 cursor-pointer font-bold text-brand-text md:min-h-0 md:text-ink md:underline"
      >
        {ts("resend")}
      </button>
    );

  return (
    <AuthShell
      mobileTop={
        step !== "done" && (
          <>
            <button
              type="button"
              onClick={back}
              aria-label={ts("back")}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface"
            >
              <ChevronLeft className="size-5 rtl:rotate-180" strokeWidth={1.8} aria-hidden />
            </button>
            <span className="text-[13px] font-bold text-text-label">
              {t("step", { n: formatNumber(stepNumber, locale) })}
            </span>
          </>
        )
      }
    >
      {step !== "done" && (
        <div
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={stepNumber}
          className="grid grid-cols-3 gap-1.5 pt-2 md:hidden"
        >
          {steps.map((s, i) => (
            <span
              key={s}
              className={cn(
                "h-1 rounded-full transition-colors duration-(--duration-base) ease-out",
                i < stepNumber ? "bg-brand" : "bg-line-control",
              )}
            />
          ))}
        </div>
      )}

      {/* Phones show only the step's own title; the page title stays for screen readers */}
      <div className={cn(step !== "done" && "max-md:sr-only")}>
        <h1 className="text-[28px] font-extrabold tracking-[-0.02em] md:text-[30px] md:tracking-[-0.03em]">
          {step === "done" ? t("doneTitle") : t("title")}
        </h1>
        {step !== "done" && <p className="mt-2 text-[14.5px] text-text-label">{t("sub")}</p>}
      </div>

      {step === "done" ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="flex flex-col gap-3"
        >
          <div
            role="status"
            className="flex flex-col items-center gap-2.5 text-center max-md:rounded-3xl max-md:bg-surface max-md:px-5 max-md:py-7 md:pb-3"
          >
            <span className="flex size-16 items-center justify-center rounded-[20px] bg-success-tint text-success-text">
              <Check className="size-7.5" strokeWidth={2.4} aria-hidden />
            </span>
            <b className="text-lg">{t("done")}</b>
            <span className="text-sm text-text-label">{t("doneText")}</span>
          </div>
          <Link href="/" className={buttonVariants({ size: "52" })}>
            {t("shop")}
          </Link>
          <Link href="/account" className={buttonVariants({ variant: "white", size: "52" })}>
            {t("account")}
          </Link>
        </motion.div>
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <button
            type="button"
            onClick={back}
            className="flex min-h-10 cursor-pointer items-center gap-1.5 self-start text-[13px] font-semibold text-text-label hover:text-ink max-md:hidden"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
            {ts("back")}
          </button>

          <div aria-live="polite">
            <h2 className="text-[28px] leading-8.5 font-extrabold tracking-[-0.02em] md:text-[22px] md:leading-normal">
              {step === "code" ? ts("enterCode") : t(`${step}Title`)}
            </h2>
            <p className="mt-1.5 text-[14.5px] leading-normal break-words text-text-label md:text-[13.5px] md:text-text-support">
              {step === "code"
                ? ts.rich("codeSent", {
                    email: () => (
                      <bdi dir="ltr" className="font-semibold text-ink">
                        {email}
                      </bdi>
                    ),
                  })
                : t(`${step}Text`)}
            </p>
          </div>

          <div className="flex flex-col gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:gap-4">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="flex flex-col gap-3 md:gap-4"
            >
              {step === "email" && (
                <Field>
                  <Label htmlFor="fp-email">{ts("email")}</Label>
                  <Input
                    id="fp-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (bad === "email") setBad(null);
                    }}
                    {...mark("email")}
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                  />
                </Field>
              )}

              {step === "code" && (
                <>
                  <CodeInput
                    autoFocus
                    value={code}
                    onChange={setCode}
                    label={(i) => ts("digit", { n: formatNumber(i, locale) })}
                  />
                  <span className="text-[12.5px] text-text-label max-md:hidden">
                    {ts("expires")} · {resend}
                  </span>
                </>
              )}

              {step === "password" && (
                <>
                  <Field>
                    <Label htmlFor="fp-password">{t("newPassword")}</Label>
                    <PasswordInput
                      id="fp-password"
                      autoFocus
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (bad === "password") setBad(null);
                      }}
                      autoComplete="new-password"
                      placeholder={ts("newPasswordPlaceholder")}
                      aria-invalid={bad === "password" || undefined}
                      aria-describedby={
                        bad === "password" ? "fp-problems fp-strength" : "fp-strength"
                      }
                    />
                    <PasswordStrength id="fp-strength" password={password} />
                  </Field>
                  <Field>
                    <Label htmlFor="fp-repeat">{t("repeatPassword")}</Label>
                    <PasswordInput
                      id="fp-repeat"
                      value={repeat}
                      onChange={(e) => {
                        setRepeat(e.target.value);
                        if (bad === "repeat") setBad(null);
                      }}
                      {...mark("repeat")}
                      autoComplete="new-password"
                    />
                  </Field>
                  <span className="flex items-center gap-2 rounded-md bg-page px-3 py-2.5 text-[12.5px] text-text-body">
                    <Lock className="size-4 shrink-0" strokeWidth={1.8} aria-hidden />
                    {t("signsOut")}
                  </span>
                </>
              )}
            </motion.div>

            <ProblemsBox id="fp-problems" problems={problems} />
            <Button
              type="submit"
              size="52"
              aria-busy={busy}
              className="aria-busy:cursor-wait aria-busy:opacity-70 md:h-12.5 md:text-[15px]"
            >
              {{ email: ts("sendCode"), code: t("continue"), password: t("save") }[step]}
            </Button>

            {step === "code" && (
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-[13px] text-text-label md:hidden">
                <button
                  type="button"
                  onClick={back}
                  className="min-h-11 cursor-pointer font-bold text-ink"
                >
                  {t("changeEmail")}
                </button>
                {resend}
              </div>
            )}
          </div>

          {step === "email" && (
            <p className="text-center text-[13px] leading-normal text-text-label">{t("social")}</p>
          )}
          {step === "code" && (
            <p className="text-center text-[13px] leading-normal text-text-label md:hidden">
              {t("codeNote")}
            </p>
          )}
        </form>
      )}
    </AuthShell>
  );
}
