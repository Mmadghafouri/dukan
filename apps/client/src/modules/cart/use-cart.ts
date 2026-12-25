"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";
import { notify } from "@/ui/toaster";
import {
  addGuestLine,
  patchGuestLine,
  readGuestCart,
  removeGuestLine,
  writeGuestCart,
} from "./guest-cart";

export type CartView = components["schemas"]["Cart"];
export type CartLine = CartView["saved"][number];

export type CartAction =
  | { kind: "add"; offer: { id: string; priceCents: number; stock: number }; quantity?: number }
  | { kind: "quantity"; line: CartLine; quantity: number }
  | { kind: "save"; line: CartLine; savedForLater: boolean }
  | { kind: "remove"; offerId: string };

class CartError extends Error {}

function answer({ data, error }: { data?: CartView; error?: unknown }) {
  if (data) return data;
  throw new CartError((error as { error?: { code?: string } })?.error?.code ?? "failed");
}

const preview = async () =>
  answer(await api.POST("/api/cart/preview", { body: { items: readGuestCart() } }));

/** The account cart; on the first load after sign-in, the guest cart is merged into it once. */
async function accountCart() {
  const guest = readGuestCart().filter((l) => !l.savedForLater);
  if (!guest.length) return answer(await api.GET("/api/cart"));
  // shortcut: a guest's Saved for later lines are dropped on merge (the route takes cart lines
  // only); send them as saved too if buyers miss them.
  const cart = answer(
    await api.POST("/api/cart/merge", {
      body: { items: guest.map(({ offerId, quantity }) => ({ offerId, quantity })) },
    }),
  );
  writeGuestCart([]);
  return cart;
}

async function runAccount(action: CartAction) {
  switch (action.kind) {
    case "add":
      return answer(
        await api.POST("/api/cart/items", {
          body: { offerId: action.offer.id, quantity: action.quantity ?? 1 },
        }),
      );
    case "quantity":
    case "save": {
      const body =
        action.kind === "quantity"
          ? { quantity: action.quantity }
          : { savedForLater: action.savedForLater };
      return answer(
        await api.PATCH("/api/cart/items/{offerId}", {
          params: { path: { offerId: action.line.offerId } },
          body,
        }),
      );
    }
    case "remove":
      return answer(
        await api.DELETE("/api/cart/items/{offerId}", {
          params: { path: { offerId: action.offerId } },
        }),
      );
  }
}

function runGuest(action: CartAction) {
  const lines = readGuestCart();
  switch (action.kind) {
    case "add":
      writeGuestCart(addGuestLine(lines, action.offer, action.quantity ?? 1));
      break;
    case "quantity":
      writeGuestCart(
        patchGuestLine(lines, action.line.offerId, {
          quantity: Math.min(action.quantity, action.line.stock),
          priceCents: action.line.priceCents,
        }),
      );
      break;
    case "save":
      writeGuestCart(
        patchGuestLine(lines, action.line.offerId, { savedForLater: action.savedForLater }),
      );
      break;
    case "remove":
      writeGuestCart(removeGuestLine(lines, action.offerId));
  }
  return preview();
}

/** The cart, for a guest (from local storage) or the signed-in account. */
export function useCart() {
  const { data: me, isPending } = useMe();
  return useQuery({
    queryKey: ["cart", Boolean(me)],
    queryFn: me ? accountCart : preview,
    enabled: !isPending,
  });
}

/**
 * A change shown at once, before the server answers, so a second press builds on the first.
 * Totals and shipping wait for the server. An add, or a move back to a seller with no package
 * yet, waits too: the line's package is not known here.
 */
export function applyAction(cart: CartView, action: CartAction): CartView {
  if (action.kind === "add") return cart;
  const id = action.kind === "remove" ? action.offerId : action.line.offerId;
  const change = (line: CartLine) =>
    line.offerId !== id
      ? [line]
      : action.kind === "quantity"
        ? [{ ...line, quantity: action.quantity }]
        : [];
  let packages = cart.packages.map((p) => ({ ...p, items: p.items.flatMap(change) }));
  let saved = cart.saved.flatMap(change);
  if (action.kind === "save") {
    const line = action.line;
    if (action.savedForLater) saved = [...saved, line];
    else {
      const home = packages.find((p) => p.store.name === line.storeName);
      if (!home) return cart;
      packages = packages.map((p) => (p === home ? { ...p, items: [...p.items, line] } : p));
    }
  }
  packages = packages.filter((p) => p.items.length);
  const count = packages.reduce(
    (n, p) => n + p.items.reduce((m, l) => m + (l.available ? l.quantity : 0), 0),
    0,
  );
  return { ...cart, packages, saved, count };
}

/**
 * Add, change, save for later and remove. Changes run one at a time, in order (one scope), and
 * show at once; the server's cart replaces the shown one when the last queued change is back.
 */
export function useCartAction() {
  const t = useTranslations("Cart");
  const { data: me } = useMe();
  const client = useQueryClient();
  const key = ["cart", Boolean(me)];
  return useMutation({
    mutationKey: ["cart"],
    scope: { id: "cart" },
    mutationFn: (action: CartAction) => (me ? runAccount(action) : runGuest(action)),
    onMutate: async (action) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<CartView>(key, (cart) => cart && applyAction(cart, action));
    },
    onSuccess: (cart) => {
      // This change still counts as running; later ones already show their own result
      if (client.isMutating({ mutationKey: ["cart"] }) <= 1) client.setQueryData(key, cart);
    },
    onError: (err) => {
      const code = err instanceof CartError || err.message === "cart_full" ? err.message : "";
      notify.error(
        code === "sold_out" ? t("soldOut") : code === "cart_full" ? t("full") : t("failed"),
      );
      void client.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

/** How many of this offer are in the cart (not Saved for later), and its line. */
export function lineOf(cart: CartView | undefined, offerId: string) {
  return cart?.packages.flatMap((p) => p.items).find((l) => l.offerId === offerId);
}
