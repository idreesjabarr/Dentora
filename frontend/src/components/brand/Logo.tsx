import Link from "next/link";
import { cn } from "@/lib/cn";
import { BrandMark } from "./BrandMark";

interface LogoProps {
  href?: string;
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

const sizeMap = {
  sm: { mark: "h-7", text: "text-[13px] tracking-[0.28em]", gap: "gap-2" },
  md: { mark: "h-9", text: "text-[15px] tracking-[0.3em]", gap: "gap-2.5" },
  lg: { mark: "h-12", text: "text-xl tracking-[0.32em]", gap: "gap-3" },
};

export function Logo({ href = "/", variant = "dark", size = "md", showWordmark = true, className }: LogoProps) {
  const s = sizeMap[size];
  const content = (
    <span className={cn("inline-flex items-center", s.gap, variant === "light" ? "text-paper" : "text-ink", className)}>
      <BrandMark className={s.mark} tone={variant === "light" ? "light" : "color"} />
      {showWordmark && (
        <span className={cn("font-semibold uppercase leading-none", s.text)} dir="ltr">
          DENTORA
        </span>
      )}
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} aria-label="DENTORA" className="inline-flex rounded-sm transition-opacity hover:opacity-70">
      {content}
    </Link>
  );
}
