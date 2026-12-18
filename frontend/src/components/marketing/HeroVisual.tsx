"use client";

import { useI18n } from "@/components/providers/I18nProvider";

function FloatingCard({
  className,
  label,
  title,
  meta,
  tag,
}: {
  className?: string;
  label: string;
  title: string;
  meta: string;
  tag: string;
}) {
  return (
    <div
      className={`absolute rounded-xl border border-hairline bg-paper/95 p-3.5 shadow-[0_18px_60px_-30px_rgba(23,25,28,0.35)] backdrop-blur-sm sm:p-4 ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</span>
        <span className="h-1.5 w-1.5 rounded-full bg-charcoal/70" aria-hidden="true" />
      </div>
      <p className="mt-2 text-[13px] font-medium leading-snug text-ink">{title}</p>
      <p className="mt-1 text-[11px] leading-snug text-muted">{meta}</p>
      <p className="mt-3 inline-flex rounded-full bg-mist px-2 py-0.5 text-[10px] font-medium text-charcoal">{tag}</p>
    </div>
  );
}

export function HeroVisual() {
  const { t } = useI18n();
  const v = t.home.hero.visual;

  return (
    <div className="relative" aria-label={v.label} role="group">
      <div className="relative aspect-[4/4.4] w-full overflow-hidden rounded-[1.75rem] border border-hairline bg-soft sm:aspect-[4/4.1]">
        <div className="hairline-grid absolute inset-0 opacity-70" aria-hidden="true" />

        <div className="absolute inset-x-5 top-5 flex items-center justify-between sm:inset-x-7 sm:top-6">
          <span className="eyebrow !text-[10px]">{v.caption}</span>
          <span className="rounded-full border border-hairline bg-paper px-2.5 py-1 text-[10px] font-medium text-charcoal">
            {v.badge}
          </span>
        </div>

        <svg
          viewBox="0 0 400 400"
          fill="none"
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 mx-auto h-[92%] w-auto max-w-none opacity-95"
        >
          <defs>
            <linearGradient id="arch-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#25282C" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#25282C" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          <g stroke="#8A9099" strokeOpacity="0.55" strokeWidth="0.8">
            <path d="M56 392V202" />
            <path d="M344 392V202" />
            <path d="M200 392V36" strokeDasharray="2 6" />
            <path d="M56 202H344" strokeDasharray="2 6" />
          </g>

          <path
            d="M64 392V206C64 118 124 54 200 54C276 54 336 118 336 206V392"
            stroke="url(#arch-fade)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M112 392V222C112 166 148 122 200 122C252 122 288 166 288 222V392"
            stroke="#25282C"
            strokeOpacity="0.28"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M160 392V248C160 218 176 198 200 198C224 198 240 218 240 248V392"
            stroke="#25282C"
            strokeOpacity="0.16"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          <circle cx="200" cy="54" r="4" fill="#17191C" />
          <circle cx="112" cy="222" r="2.6" fill="#8A9099" />
          <circle cx="288" cy="222" r="2.6" fill="#8A9099" />
          <circle cx="200" cy="198" r="2.4" fill="#25282C" />

          <g stroke="#8A9099" strokeWidth="1" strokeOpacity="0.8">
            <path d="M64 206h14M336 206h-14M112 222h12M288 222h-12M200 54v14M160 248h10M240 248h-10" />
          </g>

          <g fill="#8A9099" fontSize="8" fontFamily="var(--font-inter)" letterSpacing="1.2">
            <text x="200" y="30" textAnchor="middle">{v.midline}</text>
            <text x="30" y="206" textAnchor="middle" transform="rotate(-90 30 206)">{v.archOne}</text>
            <text x="370" y="206" textAnchor="middle" transform="rotate(90 370 206)">{v.archTwo}</text>
          </g>

          <g transform="translate(200 320)">
            <circle r="36" stroke="#25282C" strokeOpacity="0.14" />
            <circle r="22" stroke="#25282C" strokeOpacity="0.22" />
            <path d="M-30 0h60M0 -30v60" stroke="#25282C" strokeOpacity="0.2" />
            <circle r="2.2" fill="#17191C" />
          </g>
        </svg>

        <FloatingCard
          className="start-4 top-[18%] w-[52%] max-w-[13.5rem] sm:start-6"
          label={v.tagEducation}
          title={v.cardLearningTitle}
          meta={v.cardLearningMeta}
          tag={v.cardLearningTag}
        />
        <FloatingCard
          className="end-4 top-[40%] w-[54%] max-w-[14rem] sm:end-6"
          label={v.tagCollaboration}
          title={v.cardCaseTitle}
          meta={v.cardCaseMeta}
          tag={v.cardCaseTag}
        />
        <FloatingCard
          className="start-6 bottom-[8%] w-[54%] max-w-[14rem] sm:start-10"
          label={v.tagEvidence}
          title={v.cardVerifyTitle}
          meta={v.cardVerifyMeta}
          tag={v.cardVerifyTag}
        />
      </div>
      <p className="mt-3 flex items-center justify-between text-[11px] text-muted">
        <span>{v.archLabel}</span>
        <span className="ltr-numeric">DENTORA · 2026</span>
      </p>
    </div>
  );
}
