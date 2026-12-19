"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

const icons = [
  <path key="a" d="M12 3 3 8l9 5 9-5-9-5Zm-6 8.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5" />,
  <path key="b" d="M4 5h16v11H8l-4 4V5Zm4 4h8M8 12h5" />,
  <path key="c" d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6l7-3Zm-3 9 2.200 2.200L15.500 9.800" />,
];

export function PlatformSection() {
  const { t } = useI18n();
  const p = t.home.platform;
  const intro = t.home.intro;

  const pillars = [
    { title: p.pillars.oneTitle, body: p.pillars.oneBody, tone: "bg-aqua" },
    { title: p.pillars.twoTitle, body: p.pillars.twoBody, tone: "bg-mist" },
    { title: p.pillars.threeTitle, body: p.pillars.threeBody, tone: "bg-aqua" },
  ];
  const points = [intro.pointOne, intro.pointTwo, intro.pointThree];

  return (
    <section id="platform" className="scroll-mt-24">
      <div className="container-editorial py-16 sm:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-balance text-3xl font-bold leading-[1.25] text-ink sm:text-5xl">{p.title}</h2>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-charcoal/70 sm:text-base">{p.description}</p>
          <div className="mt-7">
            <Button href="#capabilities" variant="secondary" size="md">
              {t.nav.capabilities}
            </Button>
          </div>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {pillars.map((pillar, index) => (
            <article
              key={pillar.title}
              className={`flex flex-col rounded-[2rem] p-7 sm:p-8 ${pillar.tone} ${index === 1 ? "md:-translate-y-4 md:shadow-soft" : ""}`}
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-violet-deep">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {icons[index]}
                </svg>
              </span>
              <h3 className="mt-14 text-xl font-bold text-ink">{pillar.title}</h3>
              <p className="mt-3 text-[14px] leading-7 text-charcoal/70">{pillar.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-6 grid gap-8 rounded-[2rem] bg-lilac p-7 sm:p-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <h2 className="text-balance text-2xl font-bold leading-[1.3] text-ink sm:text-[2rem]">{intro.title}</h2>
            <p className="mt-4 max-w-xl text-pretty text-[15px] leading-7 text-charcoal/70">{intro.body}</p>
            <p className="mt-6 inline-flex items-center gap-3 rounded-full bg-paper px-4 py-2 text-[13px] font-semibold text-charcoal ltr-numeric">
              <span>کوردی</span>
              <span className="h-1 w-1 rounded-full bg-violet" aria-hidden="true" />
              <span>العربية</span>
              <span className="h-1 w-1 rounded-full bg-violet" aria-hidden="true" />
              <span>English</span>
            </p>
          </div>
          <ul className="flex flex-col justify-center gap-3 lg:col-span-6">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-4 rounded-2xl bg-paper px-5 py-4">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-violet-grad" aria-hidden="true" />
                <span className="text-[15px] leading-7 text-charcoal">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
