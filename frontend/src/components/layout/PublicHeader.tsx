"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";

export function PublicHeader() {
  const { t } = useI18n();
  const { user, loading } = useAuth();

  return (
    <header className="border-b border-hairline bg-paper">
      <div className="mx-auto flex h-16 w-full max-w-[70rem] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        <Logo href="/" size="sm" />
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/cases" className="hidden text-[13px] font-medium text-charcoal/80 hover:text-ink sm:inline-flex">
            {t.cases.navTitle}
          </Link>
          <Link href="/academy/courses" className="hidden text-[13px] font-medium text-charcoal/80 hover:text-ink sm:inline-flex">
            {t.academy.catalog.title}
          </Link>
          <LanguageSwitcher compact />
          {!loading && user ? (
            <Link href="/dashboard" className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper hover:bg-charcoal">
              {t.nav.dashboard}
            </Link>
          ) : (
            <Link href="/sign-in" className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper hover:bg-charcoal">
              {t.nav.signIn}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
