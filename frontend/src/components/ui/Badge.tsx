import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "dark" | "outline";

const tones: Record<Tone, string> = {
  neutral: "bg-mist text-violet-deep border-transparent",
  dark: "bg-violet text-paper border-transparent",
  outline: "bg-paper text-charcoal border-hairline",
};

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5", tones[tone], className)}>
      {children}
    </span>
  );
}
