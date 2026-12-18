import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface AlertProps {
  tone?: "neutral" | "error" | "success";
  title?: string;
  children?: ReactNode;
  className?: string;
}

const tones = {
  neutral: "border-hairline bg-soft text-charcoal",
  error: "border-charcoal/30 bg-mist text-ink",
  success: "border-hairline bg-paper text-ink",
};

export function Alert({ tone = "neutral", title, children, className }: AlertProps) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", tones[tone], className)}>
      {title && <p className="font-medium text-ink">{title}</p>}
      {children && <div className={cn(title && "mt-1", "text-[13px]")}>{children}</div>}
    </div>
  );
}
