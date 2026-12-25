"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogHeader } from "@/ui/dialog";
import { ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Select } from "@/ui/select";
import { Sheet, SheetContent } from "@/ui/sheet";
import { MapPicker, type Place, type Point } from "./map-picker";
import { type Address, type AddressFields, useAddressAction, useAddresses } from "./use-addresses";

const LABELS = ["home", "work", "other"] as const;
const COUNTRIES = ["iq", "ir", "tr", "ae"] as const;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this address; without it the form adds a new one. */
  address?: Address;
  /** The mobile button's words: "Save and deliver here" at checkout. */
  saveText?: string;
  /** Called with the saved address once the server has it. */
  onSaved?: (address: Address) => void;
};

/**
 * Add or edit an address (A v2 · Address and Addresses, M-Address-New, M-Addresses): the map
 * picker, Home / Work / Other, the fields and Make default. A modal on desktop, a bottom sheet
 * on mobile; checkout and the Addresses page share it.
 */
export function AddressForm(props: Props) {
  const t = useTranslations("Addresses");
  const mobile = useMediaQuery("(max-width: 47.99rem)");
  const title = props.address ? t("editTitle") : mobile ? t("newShort") : t("newTitle");
  // A new key each time it opens, so the form starts fresh
  const [opened, setOpened] = useState(0);
  const onOpenChange = (open: boolean) => {
    if (open) setOpened((n) => n + 1);
    props.onOpenChange(open);
  };
  const form = <Form key={`${opened}-${props.address?.id}`} {...props} mobile={mobile} />;

  if (mobile) {
    return (
      <Sheet open={props.open} onOpenChange={onOpenChange}>
        <SheetContent title={title}>{form}</SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={props.open} onOpenChange={onOpenChange}>
      {/* 7 rem from the top, so the height cap is the rest of the screen less 1 rem */}
      <DialogContent className="top-28 max-h-[calc(100dvh-8rem)] max-w-160 translate-y-0 gap-0 p-0">
        <div className="border-b border-line-divider px-6 pt-5 pb-4">
          <DialogHeader title={title} />
        </div>
        {form}
      </DialogContent>
    </Dialog>
  );
}

function Form({ address, saveText, onSaved, onOpenChange, mobile }: Props & { mobile: boolean }) {
  const t = useTranslations("Addresses");
  const { data: me } = useMe();
  const { data: list } = useAddresses();
  const act = useAddressAction();
  const countryName = (c: (typeof COUNTRIES)[number]) => t(`countries.${c}`);
  const [fields, setFields] = useState<AddressFields>(
    () =>
      address ?? {
        label: "other",
        fullName: me?.name ?? "",
        phone: "",
        street: "",
        building: "",
        city: "",
        country: countryName("iq"),
        lat: 0,
        lng: 0,
      },
  );
  const [isDefault, setIsDefault] = useState(address?.isDefault ?? !list?.length);
  const [problems, setProblems] = useState<string[]>([]);
  const set = (patch: Partial<AddressFields>) => {
    setFields((f) => ({ ...f, ...patch }));
    setProblems([]);
  };
  const countries = COUNTRIES.map((c) => ({ value: countryName(c), label: countryName(c) }));
  if (fields.country && !countries.some((c) => c.value === fields.country)) {
    countries.push({ value: fields.country, label: fields.country });
  }

  function onPlace(place: Place) {
    set({
      ...(place.street && { street: place.street }),
      ...(place.city && { city: place.city }),
      ...(place.country && { country: place.country }),
    });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    // Only the fields: an edited address also carries its id and isDefault, which the server refuses
    const clean = {
      label: fields.label,
      lat: fields.lat,
      lng: fields.lng,
      fullName: fields.fullName.trim(),
      phone: fields.phone.trim(),
      street: fields.street.trim(),
      building: fields.building?.trim() || undefined,
      city: fields.city.trim(),
      country: fields.country.trim(),
    };
    const missing = [
      !clean.street && t("errors.street"),
      !clean.city && t("errors.city"),
      !clean.fullName && t("errors.name"),
      !PHONE.test(clean.phone) && t("errors.phone"),
      !clean.country && t("errors.country"),
    ].filter((p): p is string => !!p);
    if (missing.length) return setProblems(missing);
    const before = new Set(list?.map((a) => a.id));
    act.mutate(
      address
        ? { kind: "edit", id: address.id, fields: clean, isDefault }
        : { kind: "add", fields: clean, isDefault },
      {
        onSuccess: (addresses) => {
          const saved = address
            ? addresses.find((a) => a.id === address.id)
            : addresses.find((a) => !before.has(a.id));
          if (saved) onSaved?.(saved);
          onOpenChange(false);
        },
      },
    );
  }

  const fieldBox = "flex min-w-0 flex-col gap-1.5 text-[12.5px] text-text-label max-md:gap-1";
  const point: Point | undefined = fields.lat || fields.lng ? fields : undefined;

  return (
    <form noValidate onSubmit={save} className="flex flex-col">
      <div className="flex flex-col gap-4 px-6 py-5 max-md:gap-3 max-md:px-0 max-md:pt-1 max-md:pb-4">
        <MapPicker
          value={point}
          onChange={(p) => set(p)}
          onPlace={onPlace}
          className="h-55 max-md:h-42"
        />
        <div role="radiogroup" aria-label={t("label")} className="flex gap-2">
          {LABELS.map((label) => {
            const on = fields.label === label;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set({ label })}
                className={cn(
                  "h-9.5 cursor-pointer rounded-full border px-4 text-[13.5px] transition-colors duration-(--duration-fast) max-md:h-11 max-md:flex-1 max-md:rounded-[14px] max-md:border-0",
                  on
                    ? "border-ink bg-ink font-bold text-surface"
                    : "border-line-control bg-surface font-medium text-text-body max-md:bg-soft",
                )}
              >
                {t(`labels.${label}`)}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3 max-md:gap-2">
          <label className={cn(fieldBox, "col-span-2 max-md:order-1")}>
            {t("street")}
            <Input
              value={fields.street}
              onChange={(e) => set({ street: e.target.value })}
              placeholder={t("streetPlaceholder")}
              aria-invalid={problems.includes(t("errors.street")) || undefined}
            />
          </label>
          <label className={cn(fieldBox, "max-md:order-2")}>
            {mobile ? t("buildingShort") : t("building")}
            <Input
              value={fields.building ?? ""}
              onChange={(e) => set({ building: e.target.value })}
              placeholder={t("optional")}
            />
          </label>
          <label className={cn(fieldBox, "max-md:order-2")}>
            {t("city")}
            <Input value={fields.city} onChange={(e) => set({ city: e.target.value })} />
          </label>
          <label className={cn(fieldBox, "max-md:order-3 md:order-first")}>
            {t("fullName")}
            <Input
              value={fields.fullName}
              onChange={(e) => set({ fullName: e.target.value })}
              autoComplete="name"
            />
          </label>
          <label className={cn(fieldBox, "max-md:order-3 md:order-first")}>
            {t("phone")}
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={fields.phone}
              onChange={(e) => set({ phone: e.target.value })}
              placeholder="+964 750 123 4567"
            />
          </label>
          <div className={cn(fieldBox, "max-md:order-4")}>
            <span>{t("country")}</span>
            <Select
              aria-label={t("country")}
              items={countries}
              value={fields.country}
              onValueChange={(country) => country && set({ country })}
            />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end text-[13.5px] text-text-body max-md:order-5">
            <Checkbox checked={isDefault} onCheckedChange={setIsDefault} />
            {t("makeDefault")}
          </label>
        </div>
        <ProblemsBox problems={problems} />
        {mobile && (
          <Button type="submit" size="52" aria-busy={act.isPending} className="rounded-[16px]">
            {saveText ?? t("save")}
          </Button>
        )}
      </div>
      {!mobile && (
        // Stays at the bottom of the modal while the map and fields scroll on a short screen
        <div className="sticky bottom-0 flex justify-end gap-2.5 border-t border-line-divider bg-surface px-6 pt-4 pb-5">
          <DialogClose render={<Button variant="white" size="44" className="min-w-28" />}>
            {t("cancel")}
          </DialogClose>
          <Button type="submit" size="44" aria-busy={act.isPending} className="min-w-28">
            {t("save")}
          </Button>
        </div>
      )}
    </form>
  );
}
