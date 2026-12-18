import type { ReactNode } from "react";

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-paper px-6 py-14 text-center">
      <h3 className="text-lg font-medium text-ink">{title}</h3>
      {body && <p className="mt-2 max-w-md text-[13.5px] leading-6 text-charcoal/65">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
