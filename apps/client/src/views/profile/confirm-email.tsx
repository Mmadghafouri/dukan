"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useAuthForm } from "@/modules/auth/use-auth-form";
import type { Profile } from "@/modules/auth/use-profile";
import { Button } from "@/ui/button";
import { CodeInput } from "@/ui/code-input";
import { ProblemsBox } from "@/ui/field";
import { notify } from "@/ui/toaster";

// Grey box under the profile form while the email is not confirmed: send a code, then enter it.
// `sent` means saving a new email just sent one.
export function ConfirmEmail({ email, sent }: { email: string; sent: boolean }) {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const locale = useLocale() as Locale;
  const queryClient = useQueryClient();
  const { wait, setWait, busy, problems, setProblems, problemFor, run } = useAuthForm();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const showCode = sent || codeSent;

  async function sendCode() {
    const { error, response } = await api.POST("/api/auth/email/send");
    // A code went out under a minute ago and still works
    if (response.status === 429 && error?.error.code === "resend_wait") {
      setWait(Number(response.headers.get("Retry-After")) || 60);
      return setCodeSent(true);
    }
    if (error) return setProblems([problemFor(error)]);
    setCode("");
    setWait(60);
    setCodeSent(true);
  }

  async function verify() {
    const { data, error } = await api.POST("/api/auth/email/verify", { body: { code } });
    if (error) return setProblems([problemFor(error)]);
    queryClient.setQueryData(["me"], data.user);
    queryClient.setQueryData<Profile>(
      ["profile", data.user.id],
      (old) => old && { ...old, user: data.user },
    );
    notify.success(t("emailConfirmed"));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (showCode && code.length < 6) return setProblems([ts("errors.enterCode")]);
    run(showCode ? verify : sendCode);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3 rounded-md bg-page p-4">
      <div>
        <h3 className="text-[14.5px] font-bold">{t("confirmEmail")}</h3>
        <p className="mt-0.5 text-[13px] text-text-support">
          {showCode
            ? ts.rich("codeSent", {
                email: () => (
                  <bdi dir="ltr" className="font-semibold break-all text-ink">
                    {email}
                  </bdi>
                ),
              })
            : t("confirmText")}
        </p>
      </div>
      {showCode && (
        <>
          {/* White boxes on the grey box, on mobile too */}
          <div className="max-w-90 max-md:[&_input]:bg-surface">
            <CodeInput
              value={code}
              onChange={setCode}
              label={(i) => ts("digit", { n: formatNumber(i, locale) })}
            />
          </div>
          <p className="text-[12.5px] text-text-label">
            {ts("expires")} ·{" "}
            {wait > 0 ? (
              ts("resendIn", { seconds: formatNumber(wait, locale) })
            ) : (
              <button
                type="button"
                onClick={() => run(sendCode)}
                className="cursor-pointer font-bold text-ink underline"
              >
                {ts("resend")}
              </button>
            )}
          </p>
        </>
      )}
      <ProblemsBox problems={problems} />
      <Button
        type="submit"
        variant="ink"
        size="44"
        aria-busy={busy}
        className="self-start aria-busy:cursor-wait aria-busy:opacity-70 max-md:self-stretch"
      >
        {showCode ? t("confirm") : ts("sendCode")}
      </Button>
    </form>
  );
}
