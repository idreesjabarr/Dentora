"use client";

import { Logo } from "@/components/brand/Logo";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export function CtaSection() {
  const { t } = useI18n();
  const c = t.home.cta;

  return (
    <section className="border-b border-hairline bg-paper">
      <div className="container-editorial py-14 sm:py-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-paper sm:px-12 sm:py-16 lg:px-16">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
              backgroundSize: "72px 72px",
            }}
          />
          <div className="relative flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-end">
            <div className="max-w-xl">
              <Logo href={undefined} variant="light" size="md" />
              <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.18em] text-paper/50">{c.eyebrow}</p>
              <h2 className="mt-4 text-balance text-3xl font-medium leading-[1.14] tracking-[-0.025em] sm:text-4xl">
                {c.title}
              </h2>
              <p className="mt-4 text-[14.5px] leading-7 text-paper/65">{c.description}</p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button href="/sign-up" variant="inverse" size="lg" className="w-full sm:w-auto">
                {c.primary}
              </Button>
              <Button
                href="/sign-in"
                variant="ghost"
                size="lg"
                className="w-full border border-paper/20 text-paper hover:bg-paper/10 sm:w-auto"
              >
                {c.secondary}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
