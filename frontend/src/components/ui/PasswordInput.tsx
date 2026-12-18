"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { useI18n } from "@/components/providers/I18nProvider";
import { inputClasses, inputErrorClasses } from "./Field";

interface PasswordInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { className, hasError, ...props },
  ref,
) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        ref={ref}
        type={visible ? "text" : "password"}
        className={cn(inputClasses, "pe-12", hasError && inputErrorClasses, className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? t.auth.common.hidePassword : t.auth.common.showPassword}
        className="absolute inset-y-0 end-0 flex w-11 items-center justify-center text-muted transition-colors hover:text-ink"
      >
        {visible ? (
          <svg viewBox="0 0 20 20" fill="none" className="h-4.5 w-4.5" aria-hidden="true">
            <path d="M3 3l14 14M8.5 8.6a2 2 0 0 0 2.9 2.9M6.2 6.4C4.8 7.3 3.8 8.5 3.2 10c1.3 3 3.9 4.6 6.8 4.6 1.2 0 2.3-.3 3.3-.8M9 5.5c.3 0 .7-.1 1-.1 2.9 0 5.5 1.6 6.8 4.6-.4.9-.9 1.7-1.6 2.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" fill="none" className="h-4.5 w-4.5" aria-hidden="true">
            <path d="M3.2 10c1.3-3 3.9-4.6 6.8-4.6s5.5 1.6 6.8 4.6c-1.3 3-3.9 4.6-6.8 4.6S4.5 13 3.2 10Z" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="10" cy="10" r="2" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        )}
      </button>
    </div>
  );
});
