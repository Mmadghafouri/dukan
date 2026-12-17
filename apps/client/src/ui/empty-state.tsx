import { cn } from "@/lib/utils";

// Icon on a grey tile, one bold line, one short line, one action
// (a red Button to start something, a white one to clear a filter)
export function EmptyState({
  icon,
  title,
  text,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl bg-surface p-6 text-center md:border md:border-line-card",
        className,
      )}
    >
      <span className="flex size-14 items-center justify-center rounded-[16px] bg-soft text-text-support [&_svg]:size-6.5">
        {icon}
      </span>
      <b className="text-base">{title}</b>
      <span className="text-[13.5px] leading-normal text-text-label">{text}</span>
      {action}
    </div>
  );
}
