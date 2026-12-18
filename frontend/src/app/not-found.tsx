"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { useI18n } from "@/components/providers/I18nProvider";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-paper px-5 text-center">
      <Logo href="/" size="md" />
      <p className="mt-10 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">404</p>
      <h1 className="mt-3 text-2xl font-medium tracking-tight text-ink">{t.auth.errors.notFound}</h1>
      <Link href="/" className="mt-6 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-charcoal">
        {t.common.back}
      </Link>
    </div>
  );
}
