// White card with a title and a grey line under it; borderless on mobile
export function Card({
  title,
  text,
  action,
  children,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line-card bg-surface p-5 max-md:gap-3 max-md:rounded-3xl max-md:border-0 max-md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight max-md:text-base">{title}</h2>
          {text && <p className="text-[13px] text-text-label max-md:text-[12.5px]">{text}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
