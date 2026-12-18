"use client";

import { useEffect, useRef, useState } from "react";
import { LOCALES, localeLabel, type Locale } from "@/i18n";
import { cn } from "@/lib/cn";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";

interface LanguageSwitcherProps {
  variant?: "light" | "dark";
  compact?: boolean;
  className?: string;
}

export function LanguageSwitcher({ variant = "dark", compact = false, className }: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useI18n();
  const { user, updateLanguage } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selectLocale = (next: Locale) => {
    setOpen(false);
    if (next === locale) return;
    setLocale(next);
    if (user) {
      void updateLanguage(next).catch(() => undefined);
    }
  };

  const light = variant === "light";

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.languages.switchLabel}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors",
          light
            ? "border-paper/20 text-paper hover:border-paper/50"
            : "border-hairline bg-paper text-charcoal hover:border-charcoal/40",
          compact && "px-2.5",
        )}
      >
        <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0" aria-hidden="true">
          <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.3" />
          <path d="M2.75 10h14.5M10 2.75c2.1 2 3.15 4.42 3.15 7.25S12.1 15.25 10 17.25C7.9 15.25 6.85 12.83 6.85 10S7.9 4.75 10 2.75Z" stroke="currentColor" strokeWidth="1.3" />
        </svg>
        {!compact && <span>{localeLabel(locale)}</span>}
        <svg viewBox="0 0 12 12" fill="none" className={cn("h-2.5 w-2.5 transition-transform", open && "rotate-180")} aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t.languages.label}
          className="absolute end-0 top-full z-50 mt-2 min-w-[9.5rem] overflow-hidden rounded-xl border border-hairline bg-paper p-1 shadow-[0_12px_40px_-16px_rgba(23,25,28,0.25)]"
        >
          {LOCALES.map((code) => (
            <li key={code} role="none">
              <button
                type="button"
                role="option"
                aria-selected={code === locale}
                onClick={() => selectLocale(code)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-[13px] transition-colors",
                  code === locale ? "bg-mist font-medium text-ink" : "text-charcoal hover:bg-soft",
                )}
              >
                <span>{localeLabel(code)}</span>
                <span className="text-[10px] uppercase tracking-widest text-muted">{code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
