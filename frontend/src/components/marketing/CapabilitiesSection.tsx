"use client";

import { useI18n } from "@/components/providers/I18nProvider";

export function CapabilitiesSection() {
  const { t } = useI18n();
  const c = t.home.capabilities;

  const items = [
    { index: "01", title: c.items.academyTitle, body: c.items.academyBody, phase: c.items.academyPhase },
    { index: "02", title: c.items.casesTitle, body: c.items.casesBody, phase: c.items.casesPhase },
    { index: "03", title: c.items.aiTitle, body: c.items.aiBody, phase: c.items.aiPhase },
    { index: "04", title: c.items.anatomyTitle, body: c.items.anatomyBody, phase: c.items.anatomyPhase },
    { index: "05", title: c.items.communityTitle, body: c.items.communityBody, phase: c.items.communityPhase },
    { index: "06", title: c.items.mobileTitle, body: c.items.mobileBody, phase: c.items.mobilePhase },
  ];

  return (
    <section id="capabilities" className="scroll-mt-20 border-b border-hairline bg-soft">
      <div className="container-editorial py-16 sm:py-24 lg:py-28">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow">{c.eyebrow}</p>
            <h2 className="mt-4 text-balance text-3xl font-medium leading-[1.14] tracking-[-0.025em] text-ink sm:text-4xl">
              {c.title}
            </h2>
            <p className="mt-4 text-pretty text-[15px] leading-7 text-charcoal/70">{c.description}</p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-hairline bg-paper px-3 py-1.5 text-[11px] font-medium text-charcoal">
            <span className="h-1.5 w-1.5 rounded-full bg-muted" aria-hidden="true" />
            {c.badge}
          </span>
        </div>

        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article key={item.index} className="flex flex-col bg-paper p-6 transition-colors hover:bg-mist/60 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-medium tabular-nums tracking-widest text-muted">{item.index}</span>
                <span className="rounded-full bg-mist px-2.5 py-0.5 text-[10px] font-medium text-charcoal">{item.phase}</span>
              </div>
              <h3 className="mt-8 text-lg font-medium tracking-tight text-ink">{item.title}</h3>
              <p className="mt-2 text-[13.5px] leading-6 text-charcoal/65">{item.body}</p>
            </article>
          ))}
        </div>

        <p className="mt-5 text-[12px] text-muted">{c.disclaimer}</p>
      </div>
    </section>
  );
}
