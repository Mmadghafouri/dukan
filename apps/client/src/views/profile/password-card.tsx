"use client";

import { useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { api } from "@/lib/api";
import { PasswordInput, PasswordStrength } from "@/modules/auth/password-field";
import { useAuthForm } from "@/modules/auth/use-auth-form";
import type { Profile } from "@/modules/auth/use-profile";
import { Button } from "@/ui/button";
import { Field, ProblemsBox } from "@/ui/field";
import { Label } from "@/ui/label";
import { Card } from "./card";

export function PasswordCard({
  profile: { hasPassword },
  save,
}: {
  profile: Profile;
  save: (profile: Profile) => void;
}) {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const tf = useTranslations("ForgotPassword");
  const queryClient = useQueryClient();
  const { busy, problems, setProblems, problemFor, run } = useAuthForm();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [done, setDone] = useState(false);
  // The form stays shut until "Set password" or "Change password" is pressed
  const [open, setOpen] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone(false);
    if (hasPassword && !current) return setProblems([t("enterCurrent")]);
    if (password.length < 8) return setProblems([ts("errors.shortPassword")]);
    if (password !== repeat) return setProblems([tf("mismatch")]);

    run(async () => {
      const { data, error } = await api.PATCH("/api/me", {
        body: { password, ...(hasPassword && { currentPassword: current }) },
      });
      if (error) return setProblems([problemFor(error)]);
      save(data);
      setCurrent("");
      setPassword("");
      setRepeat("");
      setDone(true);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["sessions"] });
    });
  }

  function close() {
    setOpen(false);
    setCurrent("");
    setPassword("");
    setRepeat("");
    setProblems([]);
  }

  return (
    <Card
      title={ts("password")}
      text={t("passwordText")}
      action={
        !open && (
          <Button
            variant="white"
            onClick={() => {
              setDone(false);
              setOpen(true);
            }}
            className="max-md:h-10 max-md:bg-soft"
          >
            <KeyRound className="size-4" strokeWidth={1.8} aria-hidden />
            {hasPassword ? t("changePassword") : t("setPassword")}
          </Button>
        )
      }
    >
      <div role="status" className="empty:hidden">
        {done && (
          <p className="rounded-md bg-success-tint px-3.5 py-3 text-[13.5px] text-success-text">
            {t("passwordUpdated")}
          </p>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <form noValidate onSubmit={submit} className="flex flex-col gap-4 max-md:gap-3">
              <div className="grid items-start gap-3.5 lg:auto-cols-fr lg:grid-flow-col">
                {hasPassword && (
                  <Field>
                    <Label htmlFor="pw-current">{t("currentPassword")}</Label>
                    <PasswordInput
                      id="pw-current"
                      value={current}
                      onChange={(e) => setCurrent(e.target.value)}
                      autoComplete="current-password"
                      autoFocus
                    />
                  </Field>
                )}
                <Field>
                  <Label htmlFor="pw-new">{tf("newPassword")}</Label>
                  <PasswordInput
                    id="pw-new"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    aria-describedby="pw-strength"
                    autoFocus={!hasPassword}
                  />
                  <PasswordStrength id="pw-strength" password={password} />
                </Field>
                <Field>
                  <Label htmlFor="pw-repeat">{tf("repeatPassword")}</Label>
                  <PasswordInput
                    id="pw-repeat"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
              <ProblemsBox problems={problems} />
              <div className="grid grid-cols-2 gap-2.5 self-start max-md:self-stretch">
                <Button
                  type="submit"
                  aria-busy={busy}
                  className="aria-busy:cursor-wait aria-busy:opacity-70 max-md:h-12"
                >
                  {hasPassword ? t("updatePassword") : t("setPassword")}
                </Button>
                <Button
                  type="button"
                  variant="white"
                  onClick={close}
                  className="max-md:h-12 max-md:bg-soft"
                >
                  {t("cancel")}
                </Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
