"use client";

import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useI18n } from "@/components/providers/I18nProvider";

interface AuthShellProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthShell({ eyebrow, title, subtitle, children }: AuthShellProps) {
  const { t } = useI18n();
  const points = [t.home.intro.pointOne, t.home.intro.pointTwo, t.home.intro.pointThree];

  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-12">
      <aside className="relative hidden overflow-hidden bg-violet-deep p-10 text-paper lg:col-span-5 lg:flex lg:flex-col xl:col-span-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-smile.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-[65%_30%] opacity-70 rtl:-scale-x-100"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#241466]/95 via-[#6c4fe0]/60 to-[#a98bf3]/30" />
        <div className="relative flex items-center justify-between">
          <Logo href="/" variant="light" size="md" />
          <span className="text-[10px] uppercase tracking-[0.2em] text-paper/40">{t.common.phaseLabel}</span>
        </div>

        <div className="relative mt-auto pb-4">
          <svg viewBox="0 0 300 220" fill="none" aria-hidden="true" className="mb-10 h-40 w-auto opacity-70">
            <path d="M30 218V120C30 66 74 26 150 26C226 26 270 66 270 120V218" stroke="#fff" strokeOpacity="0.3" strokeWidth="1.2" />
            <path d="M82 218V132C82 94 110 62 150 62C190 62 218 94 218 132V218" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.2" />
            <path d="M130 218V150C130 138 139 128 150 128C161 128 170 138 170 150V218" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.2" />
            <path d="M150 26V218" stroke="#fff" strokeOpacity="0.18" strokeDasharray="2 6" />
            <circle cx="150" cy="26" r="3" fill="#fff" />
          </svg>
          <p className="eyebrow !text-paper/45">{t.home.hero.eyebrow}</p>
          <p className="mt-5 max-w-sm text-balance text-[1.9rem] font-medium leading-[1.15] tracking-[-0.025em]">
            {t.home.hero.titleLine1} {t.home.hero.titleLine2}
          </p>
          <ul className="mt-8 flex flex-col gap-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[13px] leading-6 text-paper/65">
                <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-paper/60" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
          <p className="mt-10 border-t border-paper/15 pt-5 text-[11px] uppercase tracking-[0.16em] text-paper/40">
            {t.home.footer.location}
          </p>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col lg:col-span-7 xl:col-span-7">
        <div className="flex items-center justify-between px-5 py-5 sm:px-10 lg:px-12">
          <div className="lg:hidden">
            <Logo href="/" size="sm" />
          </div>
          <div className="ms-auto">
            <LanguageSwitcher />
          </div>
        </div>

        <div className="flex flex-1 items-start justify-center px-5 pb-14 pt-4 sm:px-10 sm:pt-8 lg:items-center lg:px-12 lg:pt-0">
          <div className="w-full max-w-[26rem]">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1 className="mt-3 text-balance text-[2rem] font-medium leading-[1.1] tracking-[-0.03em] text-ink sm:text-[2.4rem]">
              {title}
            </h1>
            {subtitle && <p className="mt-3 text-pretty text-[14.5px] leading-6 text-charcoal/70">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </div>

        <div className="border-t border-hairline px-5 py-4 sm:px-10 lg:px-12">
          <p className="flex items-center justify-center gap-2 text-center text-[11.5px] text-muted lg:justify-start">
            <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <rect x="3" y="7" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
              <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            {t.auth.common.securedNote}
          </p>
        </div>
      </main>
    </div>
  );
}
