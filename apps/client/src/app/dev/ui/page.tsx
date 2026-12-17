import type { Metadata } from "next";
import { Button } from "@/ui/button";
import { FieldsDemo } from "./fields-demo";

export const metadata: Metadata = { title: "UI kit · Store App" };

const variants = [
  { variant: "red", label: "Add to cart" },
  { variant: "ink", label: "Top up" },
  { variant: "soft", label: "Cancel" },
  { variant: "white", label: "Compare offers" },
] as const;

const sizes = ["44", "46", "48", "52"] as const;

export default function DevUiPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[22px] font-extrabold tracking-tight md:text-3xl">UI kit</h1>
        <p className="text-sm text-text-support">Primitives built from the design tokens.</p>
      </header>

      <section
        aria-labelledby="h-buttons"
        className="flex min-w-0 flex-col gap-5 rounded-xl bg-surface p-5 md:border md:border-line-card md:p-6"
      >
        <div>
          <h2 id="h-buttons" className="text-lg font-extrabold">
            Buttons
          </h2>
          <p className="mt-1.5 text-[13.5px] text-text-support">
            Red (one per view), ink, soft grey and white with a line, at 44, 46, 48 and 52 px. Press
            scales to 0.97; Tab shows the focus ring.
          </p>
        </div>

        {variants.map(({ variant, label }) => (
          <div key={variant} className="flex flex-col gap-2.5">
            <span className="text-xs font-bold tracking-wider text-text-label uppercase">
              {variant}
            </span>
            {/* Soft grey sits on white cards in real screens, so show it there */}
            <div
              className={`flex flex-wrap items-end gap-3 rounded-lg p-4 md:p-5 ${variant === "soft" ? "border border-line-card bg-surface" : "bg-page"}`}
            >
              {sizes.map((size) => (
                <Button key={size} variant={variant} size={size}>
                  {label} · {size}
                </Button>
              ))}
            </div>
          </div>
        ))}

        <div className="flex flex-col gap-2.5">
          <span className="text-xs font-bold tracking-wider text-text-label uppercase">On ink</span>
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-ink p-4 md:p-5">
            <Button variant="white" size="44">
              Top up
            </Button>
            <Button variant="red" size="44">
              Add to cart
            </Button>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="h-fields"
        className="flex min-w-0 flex-col gap-5 rounded-xl bg-surface p-5 md:border md:border-line-card md:p-6"
      >
        <div>
          <h2 id="h-fields" className="text-lg font-extrabold">
            Fields
          </h2>
          <p className="mt-1.5 text-[13.5px] text-text-support">
            Label above, 46 px on desktop and 52 px on mobile, a grey hint or live counter below.
            Press Send to see the red invalid state and the problems box.
          </p>
        </div>
        <FieldsDemo />
      </section>
    </main>
  );
}
