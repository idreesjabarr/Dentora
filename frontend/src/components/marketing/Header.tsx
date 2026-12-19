"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";

const pill =
  "inline-flex h-9 items-center rounded-full bg-lilac px-4 text-[13px] font-semibold text-charcoal transition-colors hover:bg-mist hover:text-violet-deep";

export function Header() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const links = [
    { href: "#platform", label: t.nav.platform },
    { href: "#students", label: t.nav.students },
    { href: "#dentists", label: t.nav.dentists },
    { href: "#capabilities", label: t.nav.capabilities },
  ];
  const startLinks = links.slice(0, 2);
  const endLinks = links.slice(2);

  const cta =
    !loading && user ? (
      <Link href="/dashboard" className="hidden h-10 items-center rounded-full bg-violet-grad px-5 text-[13px] font-semibold text-paper shadow-soft transition hover:brightness-105 sm:inline-flex">
        {t.nav.dashboard}
      </Link>
    ) : (
      <Link href="/sign-up" className="hidden h-10 items-center rounded-full bg-violet-grad px-5 text-[13px] font-semibold text-paper shadow-soft transition hover:brightness-105 sm:inline-flex">
        {t.nav.signUp}
      </Link>
    );

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div
        className={cn(
          "mx-auto flex max-w-[78rem] items-center justify-between gap-3 rounded-full bg-paper/90 px-3 py-2 ring-1 ring-hairline backdrop-blur-xl transition-shadow duration-300 sm:px-4 lg:grid lg:grid-cols-[1fr_auto_1fr]",
          scrolled && "shadow-soft",
        )}
      >
        <nav aria-label={t.nav.menuLabel} className="hidden items-center gap-2 lg:flex">
          {startLinks.map((link) => (
            <a key={link.href} href={link.href} className={pill}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ps-2 lg:justify-self-center lg:ps-0">
          <Logo size="md" />
        </div>

        <div className="flex items-center justify-end gap-2">
          <nav aria-label={t.nav.menuLabel} className="hidden items-center gap-2 lg:flex">
            {endLinks.map((link) => (
              <a key={link.href} href={link.href} className={pill}>
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>

          {!loading && !user && (
            <Link href="/sign-in" className="hidden h-10 items-center px-3 text-[13px] font-semibold text-charcoal transition-colors hover:text-violet-deep xl:inline-flex">
              {t.nav.signIn}
            </Link>
          )}
          {cta}

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-lilac text-ink transition-colors hover:bg-mist lg:hidden"
          >
            {open ? (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                <path d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="fixed inset-x-0 bottom-0 top-[4.75rem] z-40 overflow-y-auto bg-paper px-3 pb-8 pt-3 lg:hidden">
          <nav aria-label={t.nav.menuLabel} className="mx-auto flex max-w-xl flex-col gap-2">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-2xl bg-lilac px-5 py-4 text-base font-semibold text-ink"
              >
                {link.label}
                <svg viewBox="0 0 16 16" className="h-4 w-4 text-violet rtl:-scale-x-100" fill="none" aria-hidden="true">
                  <path d="M2.5 8h10M9 4.5 12.5 8 9 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            ))}

            <div className="mt-4 flex flex-col gap-3">
              {!loading && user ? (
                <Link href="/dashboard" onClick={() => setOpen(false)} className="flex h-12 items-center justify-center rounded-full bg-violet-grad text-sm font-semibold text-paper">
                  {t.nav.dashboard}
                </Link>
              ) : (
                <>
                  <Link href="/sign-up" onClick={() => setOpen(false)} className="flex h-12 items-center justify-center rounded-full bg-violet-grad text-sm font-semibold text-paper">
                    {t.nav.signUp}
                  </Link>
                  <Link href="/sign-in" onClick={() => setOpen(false)} className="flex h-12 items-center justify-center rounded-full border border-hairline text-sm font-semibold text-ink">
                    {t.nav.signIn}
                  </Link>
                </>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between rounded-2xl bg-soft px-5 py-4">
              <span className="text-sm font-semibold text-charcoal">{t.languages.label}</span>
              <LanguageSwitcher />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
