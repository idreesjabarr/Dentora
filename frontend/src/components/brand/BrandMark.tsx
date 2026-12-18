import { cn } from "@/lib/cn";

export function BrandMark({ className, title = "DENTORA" }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label={title}
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <path
        d="M6.5 25.5V14.5C6.5 8.98 10.75 4.75 16 4.75C21.25 4.75 25.5 8.98 25.5 14.5V25.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M16 25.5V17" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="16" cy="12.75" r="2.4" fill="currentColor" />
    </svg>
  );
}
