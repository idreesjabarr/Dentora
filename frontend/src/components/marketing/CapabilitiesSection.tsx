"use client";

import { useI18n } from "@/components/providers/I18nProvider";

const tones = ["bg-aqua", "bg-lilac", "bg-orchid text-paper", "bg-lilac", "bg-aqua", "bg-mist"];

export function CapabilitiesSection() {
  const { t } = useI18n();
  const c = t.home.capabilities;

  const items = [
    { title: c.items.academyTitle, body: c.items.academyBody, phase: c.items.academyPhase },
    { title: c.items.casesTitle, body: c.items.casesBody, phase: c.items.casesPhase },
    { title: c.items.aiTitle, body: c.items.aiBody, phase: c.items.aiPhase },
    { title: c.items.anatomyTitle, body: c.items.anatomyBody, phase: c.items.anatomyPhase },
    { title: c.items.communityTitle, body: c.items.communityBody, phase: c.items.communityPhase },
    { title: c.items.mobileTitle, body: c.items.mobileBody, phase: c.items.mobilePhase },
  ];

  return (
    <section id="capabilities" className="scroll-mt-24">
      <div className="container-editorial pb-16 sm:pb-24">
        <div className="grid gap-5 lg:grid-cols-12 lg:items-end">
          <h2 className="text-balance text-3xl font-bold leading-[1.25] text-ink sm:text-5xl lg:col-span-7">{c.title}</h2>
          <div className="lg:col-span-5">
            <p className="text-pretty text-[15px] leading-7 text-charcoal/70">{c.description}</p>
            <span className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-lilac px-3.5 py-1.5 text-[12px] font-semibold text-violet-deep">
              <span className="h-2 w-2 rounded-full bg-violet" aria-hidden="true" />
              {c.badge}
            </span>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => {
            const onPurple = tones[index].includes("text-paper");
            return (
              <article key={item.title} className={`flex min-h-[15rem] flex-col rounded-[2rem] p-7 ${tones[index]}`}>
                <span
                  className={`w-fit rounded-full px-3 py-1 text-[11px] font-semibold ${
                    onPurple ? "bg-paper/25 text-paper" : "bg-paper text-violet-deep"
                  }`}
                >
                  {item.phase}
                </span>
                <h3 className={`mt-auto text-xl font-bold ${onPurple ? "text-paper" : "text-ink"}`}>{item.title}</h3>
                <p className={`mt-2 text-[14px] leading-7 ${onPurple ? "text-paper/85" : "text-charcoal/70"}`}>{item.body}</p>
              </article>
            );
          })}
        </div>

        <p className="mt-5 text-[12px] text-muted">{c.disclaimer}</p>
      </div>
    </section>
  );
}
