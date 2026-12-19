"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

const avatars = ["from-[#a98bf3] to-[#6c4fe0]", "from-[#7fd6e0] to-[#8b6cf0]", "from-[#c7b6fb] to-[#a98bf3]"];

export function CtaSection() {
  const { t } = useI18n();
  const c = t.home.cta;

  return (
    <section>
      <div className="container-editorial pb-16 sm:pb-24">
        <div className="rounded-[2rem] bg-lilac px-6 py-14 text-center sm:rounded-[2.5rem] sm:px-12 sm:py-20">
          <div className="mx-auto flex w-fit -space-x-3 rtl:space-x-reverse" aria-hidden="true">
            {avatars.map((tone) => (
              <span key={tone} className={`h-12 w-12 rounded-full border-4 border-lilac bg-gradient-to-br ${tone}`} />
            ))}
          </div>
          <h2 className="mx-auto mt-6 max-w-3xl text-balance text-3xl font-bold leading-[1.3] text-ink sm:text-5xl">{c.title}</h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[15px] leading-7 text-charcoal/70">{c.description}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button href="/sign-up" size="lg" className="w-full sm:w-auto">
              {c.primary}
            </Button>
            <Button href="/sign-in" variant="inverse" size="lg" className="w-full sm:w-auto">
              {c.secondary}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
