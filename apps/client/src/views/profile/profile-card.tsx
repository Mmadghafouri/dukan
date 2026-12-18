"use client";

import { Camera, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { localeNames, routing, type Locale } from "@/i18n/routing";
import { useSwitchLocale } from "@/i18n/use-switch-locale";
import { api } from "@/lib/api";
import { PasswordInput } from "@/modules/auth/password-field";
import { isEmail, useAuthForm } from "@/modules/auth/use-auth-form";
import type { Profile } from "@/modules/auth/use-profile";
import { Button } from "@/ui/button";
import { Field, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { StatusPill } from "@/ui/status-pill";
import { Card } from "./card";
import { ConfirmEmail } from "./confirm-email";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // the server's limit
const languages = routing.locales.map((code) => ({ value: code, label: localeNames[code] }));
// Same height with or without a pill, so fields side by side line up
const labelRow = "flex min-h-6 items-center gap-2";

export function ProfileCard({
  profile,
  save,
}: {
  profile: Profile;
  save: (profile: Profile) => void;
}) {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const header = useTranslations("Header");
  const { user, hasPassword } = profile;
  const { locale, switchTo } = useSwitchLocale();
  const { busy, problems, setProblems, problemFor, run } = useAuthForm();
  const photo = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? "");
  const [language, setLanguage] = useState<Locale>(locale);
  const [currentPassword, setCurrentPassword] = useState("");
  const [saved, setSaved] = useState(false);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);

  const emailChanged = email.trim().toLowerCase() !== (user.email ?? "");
  const askPassword = emailChanged && hasPassword;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const missing: string[] = [];
    if (!name.trim()) missing.push(ts("errors.enterName"));
    if (emailChanged && !isEmail(email)) missing.push(ts("errors.badEmail"));
    if (askPassword && !currentPassword) missing.push(t("enterCurrent"));
    if (missing.length) return setProblems(missing);

    run(async () => {
      const { data, error } = await api.PATCH("/api/me", {
        body: {
          name,
          locale: language,
          ...(emailChanged && { email }),
          ...(askPassword && { currentPassword }),
        },
      });
      if (error) {
        const taken = error.error.code === "email_taken";
        return setProblems([taken ? t("emailTaken") : problemFor(error)]);
      }
      save(data);
      setName(data.user.name);
      setEmail(data.user.email ?? "");
      setCurrentPassword("");
      setSaved(true);
      // The server emailed a code to the new address
      if (emailChanged) setCodeSentTo(data.user.email);
      switchTo(language);
    });
  }

  function upload(file: File) {
    if (file.size > MAX_PHOTO_BYTES) return setProblems([ts("errors.too_large")]);
    run(async () => {
      const { data, error } = await api.POST("/api/me/avatar", {
        // The file itself is the body; the generated type only knows "binary string"
        body: file as unknown as string,
        bodySerializer: (body) => body,
        headers: { "Content-Type": file.type },
      });
      if (error) return setProblems([problemFor(error)]);
      save(data);
    });
  }

  function removePhoto() {
    run(async () => {
      const { data, error } = await api.PATCH("/api/me", { body: { removeAvatar: true } });
      if (error) return setProblems([problemFor(error)]);
      save(data);
    });
  }

  return (
    <Card title={t("profile")}>
      <div className="flex flex-wrap items-center gap-4 max-md:gap-3">
        <Avatar
          name={user.name}
          url={user.avatarUrl}
          className="size-18 text-2xl max-md:size-16 max-md:text-xl"
        />
        <input
          ref={photo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={t("changePhoto")}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same file can be picked again
            if (file) upload(file);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="white"
            size="44"
            className="px-4 max-md:bg-soft"
            onClick={() => photo.current?.click()}
          >
            <Camera className="size-4" strokeWidth={1.8} aria-hidden />
            {t("changePhoto")}
          </Button>
          {user.avatarUrl && (
            <Button variant="white" size="44" className="px-4 max-md:bg-soft" onClick={removePhoto}>
              {t("removePhoto")}
            </Button>
          )}
        </div>
      </div>

      <form
        noValidate
        onSubmit={submit}
        onChange={() => setSaved(false)}
        className="flex flex-col gap-4 max-md:gap-3"
      >
        <div className="grid gap-3.5 lg:grid-cols-2">
          <Field>
            <span className={labelRow}>
              <Label htmlFor="pf-name">{ts("fullName")}</Label>
            </span>
            <Input
              id="pf-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </Field>
          <Field>
            <span className={labelRow}>
              <Label htmlFor="pf-email">{ts("email")}</Label>
              {user.email && !emailChanged && (
                <StatusPill tone={user.emailVerified ? "green" : "amber"}>
                  {user.emailVerified ? t("verified") : t("notVerified")}
                </StatusPill>
              )}
            </span>
            <Input
              id="pf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
            />
          </Field>
          <Field>
            <span className={labelRow}>
              <Label htmlFor="pf-language">{header("language")}</Label>
            </span>
            <Select
              id="pf-language"
              items={languages}
              value={language}
              onValueChange={(value) => {
                setLanguage(value as Locale);
                setSaved(false);
              }}
            />
          </Field>
          <AnimatePresence initial={false}>
            {askPassword && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <Field>
                  <span className={labelRow}>
                    <Label htmlFor="pf-current">{t("currentForEmail")}</Label>
                  </span>
                  <PasswordInput
                    id="pf-current"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                </Field>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <ProblemsBox problems={problems} />
        <div className="flex items-center gap-3">
          <Button
            type="submit"
            aria-busy={busy}
            className="aria-busy:cursor-wait aria-busy:opacity-70 max-md:h-12 max-md:flex-1"
          >
            {t("save")}
          </Button>
          <span
            role="status"
            className="flex items-center gap-1.5 text-[13px] font-semibold text-success-text empty:hidden"
          >
            {saved && (
              <>
                <Check className="size-4" strokeWidth={2.4} aria-hidden />
                {t("saved")}
              </>
            )}
          </span>
        </div>
      </form>

      {user.email && !user.emailVerified && (
        <ConfirmEmail key={user.email} email={user.email} sent={codeSentTo === user.email} />
      )}
    </Card>
  );
}
