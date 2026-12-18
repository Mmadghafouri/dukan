"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useAuthForm } from "@/modules/auth/use-auth-form";
import { useProfile } from "@/modules/auth/use-profile";
import { ProblemsBox } from "@/ui/field";
import { Skeleton } from "@/ui/skeleton";
import { notify } from "@/ui/toaster";
import { MethodsCard } from "./methods-card";
import { PasswordCard } from "./password-card";
import { ProfileCard } from "./profile-card";
import { SessionsCard } from "./sessions-card";

export function ProfileView() {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const account = useTranslations("Account");
  const params = useSearchParams();
  const router = useRouter();
  const { problemFor } = useAuthForm();
  const { profile, failed, save } = useProfile();
  const linked = params.get("linked");
  const error = params.get("error");

  // Back from linking Google: say how it went once, then clean the address
  useEffect(() => {
    if (!linked && !error) return;
    if (error) notify.error(problemFor({ error: { code: error } }), { id: "google-link" });
    else notify.success(t("linkedToast", { provider: "Google" }), { id: "google-link" });
    router.replace("/account/profile", { scroll: false });
  }, [linked, error, problemFor, router, t]);

  return (
    <>
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
          {account("profile")}
        </h1>
        <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("sub")}</p>
      </div>
      {profile ? (
        <>
          <ProfileCard profile={profile} save={save} />
          {/* A password needs an email to sign in with */}
          {profile.user.email && <PasswordCard profile={profile} save={save} />}
          <MethodsCard profile={profile} save={save} />
          <SessionsCard userId={profile.user.id} />
        </>
      ) : failed ? (
        <ProblemsBox problems={[ts("errors.generic")]} />
      ) : (
        ["h-80", "h-60", "h-72", "h-56"].map((height) => (
          <Skeleton key={height} className={`${height} rounded-2xl max-md:rounded-3xl`} />
        ))
      )}
    </>
  );
}
