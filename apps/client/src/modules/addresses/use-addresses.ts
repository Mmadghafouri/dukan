"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";
import { notify } from "@/ui/toaster";

export type Address = components["schemas"]["Address"];
export type AddressFields = Omit<Address, "id" | "isDefault">;
type List = { addresses: Address[] };

function answer({ data, error }: { data?: List; error?: unknown }) {
  if (data) return data.addresses;
  throw new Error((error as { error?: { code?: string } })?.error?.code ?? "failed");
}

/** The buyer's addresses, the default first. Signed-in only. */
export function useAddresses() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["addresses", me?.id],
    queryFn: async () => answer(await api.GET("/api/addresses")),
    enabled: !!me,
  });
}

export type AddressAction =
  | { kind: "add"; fields: AddressFields; isDefault: boolean }
  | { kind: "edit"; id: string; fields: AddressFields; isDefault: boolean }
  | { kind: "default"; id: string }
  | { kind: "delete"; id: string };

async function run(action: AddressAction) {
  const id = { params: { path: { id: "id" in action ? action.id : "" } } };
  switch (action.kind) {
    case "add":
      return answer(
        await api.POST("/api/addresses", {
          body: { ...action.fields, isDefault: action.isDefault },
        }),
      );
    case "edit":
      return answer(
        await api.PATCH("/api/addresses/{id}", {
          ...id,
          body: { ...action.fields, ...(action.isDefault && { isDefault: true as const }) },
        }),
      );
    case "default":
      return answer(await api.POST("/api/addresses/{id}/default", id));
    case "delete":
      return answer(await api.DELETE("/api/addresses/{id}", id));
  }
}

/** Add, edit, delete or make default; every answer is the whole list, which replaces the cache. */
export function useAddressAction() {
  const t = useTranslations("Addresses");
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  return useMutation({
    mutationFn: run,
    onSuccess: (addresses) => queryClient.setQueryData(["addresses", me?.id], addresses),
    onError: (err) => notify.error(t(err.message === "too_many" ? "tooMany" : "failed")),
  });
}

/** One line for lists: "60 Meter Street, Building 12, Erbil, Iraq". */
export const addressLine = (a: AddressFields) =>
  [a.street, a.building, a.city, a.country].filter(Boolean).join(", ");
