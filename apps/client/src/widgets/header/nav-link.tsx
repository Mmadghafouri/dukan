"use client";

import { Suspense } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type Props = React.ComponentProps<typeof Link>;

/** A link of the header's second row, underlined in red on its own page. */
export function NavLink(props: Props) {
  // The prerendered page does not know the open page: plain links until it does
  return (
    <Suspense fallback={<Plain {...props} />}>
      <Current {...props} />
    </Suspense>
  );
}

function Current(props: Props) {
  return <Plain current={usePathname() === props.href} {...props} />;
}

function Plain({ current, className, ...props }: Props & { current?: boolean }) {
  return (
    <Link
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex items-center gap-1.5 rounded-sm transition-colors duration-(--duration-fast) hover:text-brand",
        current &&
          "font-bold text-ink underline decoration-brand decoration-2 underline-offset-8 hover:text-ink",
        className,
      )}
      {...props}
    />
  );
}
