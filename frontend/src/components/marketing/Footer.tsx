"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useI18n } from "@/components/providers/I18nProvider";

export function Footer() {
  const { t } = useI18n();
  const f = t.home.footer;

  const platformLinks = [
    { href: "#platform", label: f.platformLink1 },
    { href: "#students", label: f.platformLink2 },
    { href: "#dentists", label: f.platformLink3 },
    { href: "#capabilities", label: f.platformLink4 },
  ];

  const accountLinks = [
    { href: "/sign-in", label: f.accountLink1 },
    { href: "/sign-up", label: f.accountLink2 },
    { href: "/forgot-password", label: f.accountLink3 },
  ];

  return (
    <footer className="mx-3 mb-3 rounded-[2rem] bg-soft sm:mx-6 sm:mb-6 sm:rounded-[2.5rem]">
      <div className="container-editorial pb-8 pt-14 sm:pb-10 sm:pt-20">
        <div className="grid gap-10 border-b border-hairline pb-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo size="md" />
            <p className="mt-4 max-w-xs text-[13.5px] leading-6 text-charcoal/65">{f.description}</p>
            <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">{f.location}</p>
          </div>

          <div className="md:col-span-2">
            <p className="eyebrow">{f.platformTitle}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {platformLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-[13.5px] text-charcoal/75 transition-colors hover:text-violet-deep">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="eyebrow">{f.accountTitle}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {accountLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-[13.5px] text-charcoal/75 transition-colors hover:text-violet-deep">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="eyebrow">{f.languageTitle}</p>
            <div className="mt-4">
              <LanguageSwitcher />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-6 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © 2026 DENTORA. {f.rights}
          </p>
          <p>{f.phaseNote}</p>
        </div>
      </div>
    </footer>
  );
}
