"use client";

import { useId } from "react";

export const filterBox =
  "flex min-w-0 flex-col gap-3 lg:rounded-lg lg:border lg:border-line-card lg:bg-surface lg:p-4";

/** One filter: a white box in the desktop column, a plain section in the mobile sheet. */
export function FilterBox({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={filterBox}>
      <div className="flex items-center justify-between gap-3">
        <h3 id={id} className="text-sm font-bold max-lg:text-[15px] max-lg:font-extrabold">
          {title}
        </h3>
        {note && <span className="text-xs text-text-label">{note}</span>}
      </div>
      {children}
    </div>
  );
}
