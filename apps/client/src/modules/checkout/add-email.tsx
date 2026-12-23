"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { api } from "@/lib/api";
import { isEmail, useAuthForm } from "@/modules/auth/use-auth-form";
import { useMe } from "@/modules/auth/use-me";
import { Button } from "@/ui/button";
import { ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { ConfirmEmail } from "@/views/profile/confirm-email";

/**
 * On the Address step for an account without a confirmed email (Telegram only): add an email,
 * get a 6-digit code, enter it. Checkout waits until it is confirmed (order emails need it).
 */
export function AddEmail() {
  const t = useTranslations("CheckoutPage");
  const ts = useTranslations("SignIn");
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { busy, problems, setProblems, problemFor, run } = useAuthForm();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  if (!me || me.emailVerified) return null;

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email)) return setProblems([ts("errors.badEmail")]);
    run(async () => {
      const { data, error } = await api.PATCH("/api/me", { body: { email: email.trim() } });
      if (error) {
        const taken = error.error.code === "email_taken";
        return setProblems([taken ? t("emailTaken") : problemFor(error)]);
      }
      // The server emailed a code to it
      queryClient.setQueryData(["me"], data.user);
      setSent(true);
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-[16px] border border-line-card bg-surface p-5 max-md:rounded-3xl max-md:border-0 max-md:p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-brand-tint text-brand">
          <MailCheck className="size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <div>
          <h2 className="text-base font-extrabold">{t("addEmail")}</h2>
          <p className="mt-0.5 text-[13px] text-text-support">{t("addEmailText")}</p>
        </div>
      </div>
      {me.email ? (
        <ConfirmEmail email={me.email} sent={sent} />
      ) : (
        <form noValidate onSubmit={add} className="flex flex-col gap-3">
          <div className="flex gap-2 max-md:flex-col">
            <Input
              type="email"
              autoComplete="email"
              aria-label={ts("email")}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setProblems([]);
              }}
              className="flex-1"
            />
            <Button type="submit" variant="ink" aria-busy={busy} className="max-md:h-13">
              {ts("sendCode")}
            </Button>
          </div>
          <ProblemsBox problems={problems} />
        </form>
      )}
    </section>
  );
}
