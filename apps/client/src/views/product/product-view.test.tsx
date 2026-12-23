import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { setOpenedCard } from "@/modules/catalog/opened-card";
import type { Offer, Product } from "./pick";
import { ProductView } from "./product-view";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/p/x",
  useRouter: () => ({ push: vi.fn() }),
}));

const offer = (id: string, store: string, priceCents: number, extra: Partial<Offer> = {}) => ({
  id,
  best: false,
  priceCents,
  stock: 10,
  handlingDays: 1,
  warrantyMonths: 12,
  photos: [],
  store: { slug: store.toLowerCase(), name: store, rating: 4.8, happyPercent: 96 },
  ...extra,
});
const labels = (...values: string[]) => values.map((value) => ({ value, label: `l-${value}` }));
const product: Product = {
  slug: "x",
  title: "Nova X",
  images: ["grey.jpg", "blue.jpg"],
  brand: { slug: "nova", name: "Nova" },
  categories: [{ slug: "phones", name: "Phones" }],
  rating: 4.7,
  ratingCount: 10,
  soldCount: 20,
  axes: [
    { key: "storage", label: "Storage", options: labels("128", "256", "512") },
    { key: "colour", label: "Colour", options: labels("grey", "blue") },
  ],
  variants: [
    {
      id: "v128",
      axes: { storage: "128", colour: "grey" },
      image: "grey.jpg",
      new: [offer("o0", "TechHaus", 84900, { stock: 0 })],
      used: [],
    },
    {
      id: "v512",
      axes: { storage: "512", colour: "grey" },
      image: "grey.jpg",
      new: [offer("o5", "TechHaus", 104900, { best: true })],
      used: [],
    },
    {
      id: "v256",
      axes: { storage: "256", colour: "grey" },
      image: "grey.jpg",
      new: [
        offer("o1", "TechHaus", 89900, { best: true, stock: 4, compareAtCents: 99900 }),
        offer("o2", "Dukan", 90900),
      ],
      used: [
        offer("o3", "SecondLife", 64000, {
          best: true,
          grade: "good",
          photos: ["mine.jpg"],
          note: "Light marks",
        }),
      ],
    },
    {
      id: "vblue",
      axes: { storage: "256", colour: "blue" },
      image: "blue.jpg",
      new: [offer("o4", "TechHaus", 89900, { best: true })],
      used: [],
    },
  ],
  specs: [{ key: "battery", label: "Battery", value: 4700, unit: "mAh" }],
  similar: [],
};

afterEach(() => {
  cleanup();
  setOpenedCard(undefined);
  vi.clearAllMocks();
});

async function open(search = "", data: Product | undefined = product) {
  // Only the product answers; the visitor is signed out and the reviews and questions fail quietly
  api.GET.mockImplementation(async (path: string) =>
    path === "/api/products/{slug}"
      ? { data, response: { status: data ? 200 : 404 } }
      : { data: undefined, error: {}, response: { status: 401 } },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <ProductView slug="x" />
        </NuqsTestingAdapter>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  if (data) await screen.findByRole("heading", { level: 1 });
}
const title = () => screen.getByRole("heading", { level: 1 }).textContent;
const picture = () => screen.getByRole("img", { name: /Nova X/ }).getAttribute("src");
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

test("opens on the best price in stock, with its other sellers", async () => {
  await open();
  expect(title()).toBe("Nova X, l-256, l-grey");
  expect(screen.getByText("Best offer")).toBeTruthy();
  expect(screen.getByText("Only 4 left at this price")).toBeTruthy();
  expect(screen.getByText("1 more new offer")).toBeTruthy();
  expect(screen.getByRole("link", { name: "TechHaus" }).getAttribute("href")).toBe("/s/techhaus");
});

test("choosing another seller swaps the offers", async () => {
  await open();
  press("Choose, Dukan");
  expect(screen.queryByText("Best offer")).toBeNull();
  expect(screen.getByRole("button", { name: "Choose, TechHaus" })).toBeTruthy();
});

test("a used offer shows its own photos, grade and note", async () => {
  await open("?condition=used");
  expect(screen.getByText("Seller photos · SecondLife")).toBeTruthy();
  expect(picture()).toBe("mine.jpg");
  expect(screen.getByText("Used · Good")).toBeTruthy();
  expect(screen.getByText("Light marks")).toBeTruthy();
});

test("a colour shows its picture, and a pick always lands on a real variant", async () => {
  await open();
  press("l-blue");
  expect(title()).toBe("Nova X, l-256, l-blue");
  expect(picture()).toBe("blue.jpg");
  // There is no blue 512, so the colour changes with it
  press("l-512");
  expect(title()).toBe("Nova X, l-512, l-grey");
  expect(picture()).toBe("grey.jpg");
});

test("a sold-out choice offers the variants in stock", async () => {
  await open();
  press("l-128, Sold out");
  expect(screen.getByText("No seller has this choice in stock right now.")).toBeTruthy();
  const list = screen.getByRole("heading", { name: "In stock now" }).nextElementSibling!;
  const rows = within(list as HTMLElement).getAllByRole("button");
  expect(rows).toHaveLength(3);
  fireEvent.click(rows[0]!);
  expect(title()).toBe("Nova X, l-512, l-grey");
});

test("a product with no variants says it is sold out", async () => {
  await open("", { ...product, axes: [], variants: [] });
  expect(title()).toBe("Nova X");
  expect(screen.getByText("Sold out")).toBeTruthy();
});

test("shows the picture of the card it was opened from while the product loads", () => {
  setOpenedCard({ slug: "x", image: "card.jpg", transitionName: "card" });
  void open();
  expect(document.querySelector("img")?.getAttribute("src")).toBe("card.jpg");
});

test("a card of another product leaves no picture behind", () => {
  setOpenedCard({ slug: "y", image: "card.jpg", transitionName: "card" });
  void open();
  expect(document.querySelector("img")).toBeNull();
});
