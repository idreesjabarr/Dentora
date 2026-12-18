"use client";

import Link from "next/link";
import { useI18n } from "@/components/providers/I18nProvider";

export function AudienceSections() {
  const { t } = useI18n();
  const s = t.home.students;
  const d = t.home.dentists;

  const blocks = [
    {
      id: "students",
      eyebrow: s.eyebrow,
      index: s.index,
      title: s.title,
      description: s.description,
      benefits: [s.benefitOne, s.benefitTwo, s.benefitThree, s.benefitFour],
      cta: s.cta,
      href: "/sign-up?type=student",
      note: s.note,
    },
    {
      id: "dentists",
      eyebrow: d.eyebrow,
      index: d.index,
      title: d.title,
      description: d.description,
      benefits: [d.benefitOne, d.benefitTwo, d.benefitThree, d.benefitFour],
      cta: d.cta,
      href: "/sign-up?type=dentist",
      note: d.note,
    },
  ];

  return (
    <section className="border-b border-hairline bg-paper">
      <div className="container-editorial py-16 sm:py-24 lg:py-28">
        <div className="grid gap-6 md:grid-cols-2 md:gap-8">
          {blocks.map((block, idx) => (
            <article
              key={block.id}
              id={block.id}
              className={`scroll-mt-24 flex flex-col rounded-[1.75rem] border border-hairline p-6 sm:p-9 ${
                idx === 1 ? "bg-soft" : "bg-paper"
              }`}
            >
              <div className="flex items-center justify-between gap-4 border-b border-hairline pb-5">
                <span className="eyebrow">{block.eyebrow}</span>
                <span className="text-[11px] font-medium tabular-nums tracking-widest text-muted">{block.index}</span>
              </div>

              <h2 className="mt-7 text-balance text-2xl font-medium leading-[1.18] tracking-[-0.02em] text-ink sm:text-[2rem]">
                {block.title}
              </h2>
              <p className="mt-4 text-pretty text-[14.5px] leading-7 text-charcoal/70">{block.description}</p>

              <ul className="mt-7 flex flex-1 flex-col">
                {block.benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3 border-t border-hairline py-3.5 text-[14px] leading-6 text-charcoal">
                    <svg viewBox="0 0 16 16" className="mt-1 h-3.5 w-3.5 shrink-0 text-muted" fill="none" aria-hidden="true">
                      <path d="M8 2.5v11M2.5 8h11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                    </svg>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 border-t border-hairline pt-6">
                <Link
                  href={block.href}
                  className="group inline-flex items-center gap-2 text-[14px] font-medium text-ink transition-colors hover:text-charcoal"
                >
                  {block.cta}
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" fill="none" aria-hidden="true">
                    <path d="M2.5 8h10M9 4.5 12.5 8 9 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
                <p className="mt-3 text-[12px] leading-relaxed text-muted">{block.note}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
