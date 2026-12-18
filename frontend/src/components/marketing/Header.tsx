"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";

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

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-colors duration-300",
        scrolled ? "border-hairline bg-paper/85 backdrop-blur-xl" : "border-transparent bg-paper",
      )}
    >
      <div className="container-editorial flex h-16 items-center justify-between gap-4 sm:h-[4.5rem]">
        <Logo size="md" />

        <nav aria-label={t.nav.menuLabel} className="hidden items-center gap-8 lg:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[13px] font-medium text-charcoal/80 transition-colors hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>

          {!loading && user ? (
            <Link
              href="/dashboard"
              className="hidden h-9 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper transition-colors hover:bg-charcoal sm:inline-flex"
            >
              {t.nav.dashboard}
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hidden h-9 items-center px-3 text-[13px] font-medium text-charcoal transition-colors hover:text-ink sm:inline-flex"
              >
                {t.nav.signIn}
              </Link>
              <Link
                href="/sign-up"
                className="hidden h-9 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper transition-colors hover:bg-charcoal sm:inline-flex"
              >
                {t.nav.signUp}
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline text-ink transition-colors hover:bg-mist lg:hidden"
          >
            {open ? (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                <path d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-hairline bg-paper lg:hidden">
          <nav aria-label={t.nav.menuLabel} className="container-editorial flex flex-col py-6">
            {links.map((link, index) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex items-baseline gap-4 border-b border-hairline py-4 text-lg font-medium text-ink"
              >
                <span className="text-[11px] tabular-nums text-muted">0{index + 1}</span>
                {link.label}
              </a>
            ))}

            <div className="mt-6 flex flex-col gap-3">
              {!loading && user ? (
                <Link
                  href="/dashboard"
                  onClick={() => setOpen(false)}
                  className="flex h-12 items-center justify-center rounded-full bg-ink text-sm font-medium text-paper"
                >
                  {t.nav.dashboard}
                </Link>
              ) : (
                <>
                  <Link
                    href="/sign-up"
                    onClick={() => setOpen(false)}
                    className="flex h-12 items-center justify-center rounded-full bg-ink text-sm font-medium text-paper"
                  >
                    {t.nav.signUp}
                  </Link>
                  <Link
                    href="/sign-in"
                    onClick={() => setOpen(false)}
                    className="flex h-12 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink"
                  >
                    {t.nav.signIn}
                  </Link>
                </>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-hairline pt-5">
              <span className="eyebrow">{t.languages.label}</span>
              <LanguageSwitcher />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
