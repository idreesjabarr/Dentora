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
      title: s.title,
      description: s.description,
      benefits: [s.benefitOne, s.benefitTwo, s.benefitThree, s.benefitFour],
      cta: s.cta,
      href: "/sign-up?type=student",
      note: s.note,
      featured: true,
    },
    {
      id: "dentists",
      title: d.title,
      description: d.description,
      benefits: [d.benefitOne, d.benefitTwo, d.benefitThree, d.benefitFour],
      cta: d.cta,
      href: "/sign-up?type=dentist",
      note: d.note,
      featured: false,
    },
  ];

  return (
    <section>
      <div className="container-editorial pb-16 sm:pb-24">
        <div className="grid gap-4 md:grid-cols-2">
          {blocks.map((block) => (
            <article
              key={block.id}
              id={block.id}
              className={`flex scroll-mt-24 flex-col rounded-[2rem] p-7 sm:p-10 ${
                block.featured ? "bg-violet-grad text-paper shadow-soft" : "bg-lilac text-ink"
              }`}
            >
              <h2 className="text-balance text-2xl font-bold leading-[1.3] sm:text-[2rem]">{block.title}</h2>
              <p className={`mt-4 text-pretty text-[14.5px] leading-7 ${block.featured ? "text-paper/85" : "text-charcoal/70"}`}>
                {block.description}
              </p>

              <ul className="mt-7 flex flex-1 flex-col gap-2.5">
                {block.benefits.map((benefit) => (
                  <li
                    key={benefit}
                    className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-3.5 text-[14px] leading-6 ${
                      block.featured ? "bg-paper/15 text-paper" : "bg-paper text-charcoal"
                    }`}
                  >
                    <span>{benefit}</span>
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" fill="none" aria-hidden="true">
                      <path d="M4 12 12 4M5.5 4H12v6.500" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-col gap-3">
                <Link
                  href={block.href}
                  className={`inline-flex h-12 w-fit items-center justify-center rounded-full px-7 text-sm font-semibold transition ${
                    block.featured ? "bg-paper text-violet-deep hover:bg-lilac" : "bg-ink text-paper hover:bg-violet-deep"
                  }`}
                >
                  {block.cta}
                </Link>
                <p className={`text-[12px] leading-relaxed ${block.featured ? "text-paper/70" : "text-muted"}`}>{block.note}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
