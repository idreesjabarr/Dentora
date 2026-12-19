"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export function Hero() {
  const { t } = useI18n();
  const h = t.home.hero;

  return (
    <section className="px-3 pb-4 pt-3 sm:px-6">
      <div className="relative mx-auto max-w-[78rem] overflow-hidden rounded-[2rem] bg-lilac sm:rounded-[2.5rem]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-smile.jpg"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-[62%_30%] rtl:-scale-x-100"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-ink/50 via-ink/10 to-ink/45 sm:bg-gradient-to-r sm:from-ink/55 sm:via-ink/15 sm:to-transparent rtl:sm:bg-gradient-to-l" />

        <div className="relative flex min-h-[36rem] flex-col justify-between gap-10 p-5 sm:min-h-[41rem] sm:p-10 lg:p-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-paper/85 px-3.5 py-1.5 text-[12px] font-semibold text-charcoal backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-violet" aria-hidden="true" />
              {h.eyebrow}
            </span>

            <h1 className="mt-6 max-w-2xl text-balance text-[2.5rem] font-bold leading-[1.15] text-paper sm:text-6xl lg:text-[4.1rem]">
              <span className="block">{h.titleLine1}</span>
              <span className="block">{h.titleLine2}</span>
            </h1>
            <p className="mt-5 max-w-lg text-pretty text-[15px] leading-7 text-paper/90 sm:text-base">{h.description}</p>

            <div className="mt-8 flex flex-col gap-3 xs:flex-row xs:items-center">
              <Button href="/sign-up" size="lg" className="w-full xs:w-auto">
                {h.primaryCta}
              </Button>
              <Button href="#platform" variant="inverse" size="lg" className="w-full xs:w-auto">
                {h.secondaryCta}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <p className="max-w-xs text-[13px] leading-6 text-paper/90">{h.note}</p>

            <dl className="grid w-full grid-cols-3 gap-2 rounded-3xl bg-paper/80 p-4 backdrop-blur-xl sm:w-auto sm:min-w-[22rem] sm:gap-6 sm:p-5">
              <div>
                <dd className="text-2xl font-bold text-ink ltr-numeric sm:text-3xl">{h.statLanguagesValue}</dd>
                <dt className="mt-1 text-[11px] leading-4 text-charcoal/70 sm:text-xs">{h.statLanguagesLabel}</dt>
              </div>
              <div>
                <dd className="text-2xl font-bold text-ink ltr-numeric sm:text-3xl">{h.statTracksValue}</dd>
                <dt className="mt-1 text-[11px] leading-4 text-charcoal/70 sm:text-xs">{h.statTracksLabel}</dt>
              </div>
              <div>
                <dd className="text-2xl font-bold text-violet-deep ltr-numeric sm:text-3xl">{h.statStandardValue}</dd>
                <dt className="mt-1 text-[11px] leading-4 text-charcoal/70 sm:text-xs">{h.statStandardLabel}</dt>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
