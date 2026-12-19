import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  optionalLabel?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, error, hint, required, optionalLabel, children, className }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-charcoal">
        <span>
          {label}
          {required && <span aria-hidden="true" className="ms-0.5 text-muted">*</span>}
        </span>
        {!required && optionalLabel && <span className="text-[11px] font-normal text-muted">{optionalLabel}</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${htmlFor}-hint`} className="text-[12px] leading-relaxed text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="text-[12px] font-medium text-charcoal">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClasses =
  "h-11 w-full rounded-xl border border-hairline bg-paper px-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-violet focus:ring-2 focus:ring-violet/20 focus:outline-none disabled:bg-mist disabled:text-muted";

export const inputErrorClasses = "border-violet-deep ring-1 ring-violet-deep/30";
