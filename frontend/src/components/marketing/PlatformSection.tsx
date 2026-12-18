"use client";

import { useI18n } from "@/components/providers/I18nProvider";

export function PlatformSection() {
  const { t } = useI18n();
  const p = t.home.platform;
  const intro = t.home.intro;

  const pillars = [
    { index: "01", title: p.pillars.oneTitle, body: p.pillars.oneBody },
    { index: "02", title: p.pillars.twoTitle, body: p.pillars.twoBody },
    { index: "03", title: p.pillars.threeTitle, body: p.pillars.threeBody },
  ];

  const points = [intro.pointOne, intro.pointTwo, intro.pointThree];

  return (
    <section id="platform" className="scroll-mt-20 border-b border-hairline">
      <div className="container-editorial py-16 sm:py-24 lg:py-28">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow">{p.eyebrow}</p>
          </div>
          <div className="lg:col-span-7">
            <h2 className="text-balance text-3xl font-medium leading-[1.12] tracking-[-0.025em] text-ink sm:text-4xl lg:text-[2.65rem]">
              {p.title}
            </h2>
            <p className="mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-charcoal/70">{p.description}</p>
          </div>
        </div>

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:mt-16 md:grid-cols-3">
          {pillars.map((pillar) => (
            <article key={pillar.index} className="group bg-paper p-6 transition-colors hover:bg-soft sm:p-8">
              <span className="text-[11px] font-medium tabular-nums tracking-widest text-muted">{pillar.index}</span>
              <h3 className="mt-6 text-xl font-medium tracking-tight text-ink">{pillar.title}</h3>
              <p className="mt-3 text-[14px] leading-6 text-charcoal/70">{pillar.body}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="border-t border-hairline bg-soft">
        <div className="container-editorial grid gap-10 py-16 sm:py-20 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <p className="eyebrow">{intro.eyebrow}</p>
            <h2 className="mt-4 text-balance text-2xl font-medium leading-[1.18] tracking-[-0.02em] text-ink sm:text-3xl lg:text-[2.15rem]">
              {intro.title}
            </h2>
            <p className="mt-4 max-w-xl text-pretty text-[15px] leading-7 text-charcoal/70">{intro.body}</p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-hairline bg-paper px-3 py-1.5 text-[12px] text-charcoal ltr-numeric">
              <span>کوردی</span>
              <span className="text-muted">·</span>
              <span>العربية</span>
              <span className="text-muted">·</span>
              <span>English</span>
            </p>
          </div>
          <ul className="flex flex-col justify-center gap-0 lg:col-span-6">
            {points.map((point, index) => (
              <li key={point} className="flex items-start gap-4 border-t border-hairline py-5 last:border-b">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-[11px] font-medium text-charcoal">
                  {index + 1}
                </span>
                <span className="text-[15px] leading-6 text-charcoal">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
