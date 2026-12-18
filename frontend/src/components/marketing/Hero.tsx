"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { HeroVisual } from "./HeroVisual";

export function Hero() {
  const { t } = useI18n();
  const h = t.home.hero;

  return (
    <section className="relative overflow-hidden border-b border-hairline">
      <div className="container-editorial pb-14 pt-10 sm:pb-20 sm:pt-14 lg:pb-24 lg:pt-16">
        <div className="flex items-center justify-between gap-4 border-b border-hairline pb-5">
          <span className="eyebrow">01 — {t.nav.platform}</span>
          <span className="eyebrow">{t.home.footer.location}</span>
        </div>

        <div className="mt-10 grid items-center gap-12 lg:mt-14 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6 xl:col-span-6">
            <p className="eyebrow animate-fade-in">{h.eyebrow}</p>
            <h1 className="mt-5 text-balance text-[2.6rem] font-medium leading-[1.04] tracking-[-0.035em] text-ink sm:text-6xl lg:text-[4.15rem] xl:text-[4.5rem]">
              <span className="block">{h.titleLine1}</span>
              <span className="block text-charcoal/55">{h.titleLine2}</span>
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-[15px] leading-7 text-charcoal/75 sm:text-base">
              {h.description}
            </p>

            <div className="mt-8 flex flex-col gap-3 xs:flex-row xs:items-center">
              <Button href="/sign-up" size="lg" className="w-full xs:w-auto">
                {h.primaryCta}
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 rtl:-scale-x-100" fill="none" aria-hidden="true">
                  <path d="M2.5 8h10M9 4.5 12.5 8 9 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Button>
              <Button href="#platform" variant="secondary" size="lg" className="w-full xs:w-auto">
                {h.secondaryCta}
              </Button>
            </div>
            <p className="mt-5 text-[12px] leading-relaxed text-muted">{h.note}</p>

            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-hairline pt-6 sm:gap-8">
              <div>
                <dt className="text-[11px] text-muted sm:text-xs">{h.statLanguagesLabel}</dt>
                <dd className="mt-1.5 text-2xl font-medium tracking-tight text-ink sm:text-3xl ltr-numeric">{h.statLanguagesValue}</dd>
              </div>
              <div className="border-s border-hairline ps-4 sm:ps-8">
                <dt className="text-[11px] text-muted sm:text-xs">{h.statTracksLabel}</dt>
                <dd className="mt-1.5 text-2xl font-medium tracking-tight text-ink sm:text-3xl ltr-numeric">{h.statTracksValue}</dd>
              </div>
              <div className="border-s border-hairline ps-4 sm:ps-8">
                <dt className="text-[11px] text-muted sm:text-xs">{h.statStandardLabel}</dt>
                <dd className="mt-1.5 text-2xl font-medium tracking-tight text-ink sm:text-3xl ltr-numeric">{h.statStandardValue}</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6 xl:col-span-6">
            <HeroVisual />
          </div>
        </div>
      </div>
    </section>
  );
}
