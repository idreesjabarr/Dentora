"use client";

import Link from "next/link";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { CaseDifficulty, CaseStatus, ClinicalCase } from "@/lib/types";

const statusTone: Record<CaseStatus, string> = {
  draft: "border-hairline bg-paper text-charcoal/80",
  submitted: "border-charcoal/30 bg-paper text-ink",
  under_review: "border-charcoal/30 bg-mist text-ink",
  revision_requested: "border-charcoal/40 bg-paper text-ink",
  approved: "border-hairline bg-mist text-ink",
  published: "border-ink bg-ink text-paper",
  rejected: "border-charcoal/25 bg-paper text-charcoal/70",
  archived: "border-hairline bg-soft text-muted",
};

const statusDot: Partial<Record<CaseStatus, string>> = {
  submitted: "bg-ink",
  under_review: "bg-charcoal",
  revision_requested: "bg-charcoal",
  approved: "bg-charcoal/60",
  published: "bg-paper",
  rejected: "bg-charcoal/40",
};

export function CaseStatusBadge({ status, className }: { status: CaseStatus; className?: string }) {
  const { t } = useI18n();
  const label = t.cases.status[status] ?? status;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5", statusTone[status] ?? statusTone.draft, className)}>
      {statusDot[status] && <span className={cn("h-1.5 w-1.5 rounded-full", statusDot[status])} aria-hidden="true" />}
      {label}
    </span>
  );
}

export function CaseDifficultyBadge({ difficulty }: { difficulty: CaseDifficulty }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-[11px] font-medium leading-5 text-charcoal/80">
      {t.cases.difficulty[difficulty] ?? difficulty}
    </span>
  );
}

export function CaseCard({ caseItem, layout = "grid" }: { caseItem: ClinicalCase; layout?: "grid" | "row" }) {
  const { t, locale } = useI18n();

  const cover = caseItem.coverImage ? (
    <img
      src={caseItem.coverImage.thumbnailUrl}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn("h-full w-full object-cover", layout === "row" ? "max-h-44" : "aspect-[16/10]")}
    />
  ) : (
    <div className={cn("flex h-full w-full items-center justify-center bg-mist text-[11px] font-semibold uppercase tracking-[0.18em] text-muted", layout === "row" ? "min-h-32" : "aspect-[16/10]")}>
      DENTORA
    </div>
  );

  return (
    <article className={cn("group overflow-hidden rounded-2xl border border-hairline bg-paper transition-colors hover:border-charcoal/30", layout === "row" && "sm:grid sm:grid-cols-[13rem_1fr]")}>
      <Link href={`/cases/${caseItem.id}`} className="block overflow-hidden bg-mist" aria-label={caseItem.title} tabIndex={-1}>
        {cover}
      </Link>
      <div className="flex flex-col gap-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {caseItem.specialty && (
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{caseItem.specialty.name}</span>
          )}
          {caseItem.isFeatured && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-paper">{t.cases.admin.featured}</span>}
        </div>
        <h3 className="text-[15.5px] font-medium leading-snug tracking-tight text-ink">
          <Link href={`/cases/${caseItem.id}`} className="underline-offset-4 hover:underline">
            {caseItem.title}
          </Link>
        </h3>
        {caseItem.summary && <p className="line-clamp-2 text-[13px] leading-6 text-charcoal/70">{caseItem.summary}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
          {caseItem.author && <span className="text-charcoal/80">{caseItem.author.name}</span>}
          {caseItem.author?.verified && <span aria-label={t.cases.detail.verified}>{t.cases.detail.verified}</span>}
          {caseItem.publishedAt && <span>{formatDateTime(caseItem.publishedAt, locale)}</span>}
          <CaseDifficultyBadge difficulty={caseItem.difficulty} />
          <span className="ltr-numeric">{caseItem.readingMinutes} {t.cases.library.readingTime}</span>
          {caseItem.viewsCount > 0 && <span className="ltr-numeric">{caseItem.viewsCount} {t.cases.library.views}</span>}
        </div>
        {caseItem.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {caseItem.tags.slice(0, 4).map((tag) => (
              <span key={tag.id} className="rounded-full bg-soft px-2 py-0.5 text-[10.5px] text-charcoal/70">#{tag.name}</span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
