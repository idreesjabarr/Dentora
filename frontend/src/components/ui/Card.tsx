import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-3xl border border-hairline bg-paper p-5 shadow-[0_1px_0_rgba(108,79,224,0.04)] sm:p-6", className)}>{children}</section>;
}
