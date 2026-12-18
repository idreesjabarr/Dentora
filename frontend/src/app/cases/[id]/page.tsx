"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { CaseBody } from "@/components/cases/CaseBody";
import { CaseDifficultyBadge } from "@/components/cases/CaseCard";
import { CaseDiscussion, ReportPanel } from "@/components/cases/CaseDiscussion";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { ClinicalCaseDetail } from "@/lib/types";

export default function CaseDetailPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [caseItem, setCaseItem] = useState<ClinicalCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const viewSent = useRef(false);

  const load = useCallback(async () => {
    if (!Number.isFinite(id) || id <= 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await casesApi.get(id);
      setCaseItem(result);
    } catch (err) {
      const description = describeApiError(err, t);
      if (err && typeof err === "object" && "status" in err && (err as { status: number }).status === 404) {
        setNotFound(true);
      } else {
        setError(description);
      }
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    if (!caseItem || viewSent.current || caseItem.status !== "published") return;
    viewSent.current = true;
    casesApi.view(caseItem.id).catch(() => undefined);
  }, [caseItem]);

  async function toggleBookmark() {
    if (!caseItem || !user) return;
    setBookmarkBusy(true);
    setMessage(null);
    try {
      if (caseItem.bookmarkedByMe) {
        const res = await casesApi.unbookmark(caseItem.id);
        setCaseItem({ ...caseItem, bookmarkedByMe: res.bookmarked, bookmarksCount: res.bookmarksCount });
        setMessage(t.cases.library.unsavedMessage);
      } else {
        const res = await casesApi.bookmark(caseItem.id);
        setCaseItem({ ...caseItem, bookmarkedByMe: res.bookmarked, bookmarksCount: res.bookmarksCount });
        setMessage(t.cases.library.savedMessage);
      }
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBookmarkBusy(false);
    }
  }

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:py-10">
        {loading ? (
          <div className="flex flex-col gap-4 py-10" role="status" aria-label={t.common.loading}>
            <div className="h-3 w-28 animate-pulse rounded bg-mist" />
            <div className="h-8 w-3/4 animate-pulse rounded bg-mist" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-mist" />
            <Spinner />
          </div>
        ) : notFound ? (
          <div className="flex flex-col items-start gap-4">
            <Alert tone="error">{t.auth.errors.notFound}</Alert>
            <Button href="/cases" size="sm" variant="secondary">{t.cases.detail.back}</Button>
          </div>
        ) : error && !caseItem ? (
          <div className="flex flex-col gap-3">
            <Alert tone="error">{error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        ) : caseItem ? (
          <article className="flex flex-col gap-7">
            <header className="flex flex-col gap-4">
              <Link href="/cases" className="text-[12.5px] font-medium text-charcoal/70 underline-offset-4 hover:text-ink hover:underline">← {t.cases.detail.back}</Link>
              <div className="flex flex-wrap items-center gap-2">
                {caseItem.specialty && <Badge tone="dark">{caseItem.specialty.name}</Badge>}
                {caseItem.category && <Badge>{caseItem.category.name}</Badge>}
                <CaseDifficultyBadge difficulty={caseItem.difficulty} />
                {caseItem.status !== "published" && <Badge tone="outline">{t.cases.status[caseItem.status]}</Badge>}
                {caseItem.language && <Badge tone="outline">{t.languages[caseItem.language]}</Badge>}
              </div>
              <h1 className="text-balance text-[1.75rem] font-medium leading-tight tracking-tight text-ink sm:text-[2.25rem]" dir="auto">
                {caseItem.title}
              </h1>
              {caseItem.summary && <p className="max-w-3xl text-[15px] leading-7 text-charcoal/70" dir="auto">{caseItem.summary}</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted">
                {caseItem.author && (
                  <span className="text-charcoal/85">
                    {t.cases.detail.by}{" "}
                    {caseItem.author.username ? (
                      <Link href={`/u/${caseItem.author.username}`} className="font-medium text-ink underline-offset-4 hover:underline">{caseItem.author.name}</Link>
                    ) : (
                      <span className="font-medium text-ink">{caseItem.author.name}</span>
                    )}
                    {caseItem.author.verified && <span className="ms-2 text-[11px] text-ink">· {t.cases.detail.verified}</span>}
                  </span>
                )}
                {caseItem.publishedAt && <span>{t.cases.detail.publishedOn}: {formatDateTime(caseItem.publishedAt, locale)}</span>}
                {caseItem.updatedAt && <span>{t.cases.detail.updatedOn}: {formatDateTime(caseItem.updatedAt, locale)}</span>}
                <span className="ltr-numeric">{caseItem.readingMinutes} {t.cases.library.readingTime}</span>
                <span className="ltr-numeric">{caseItem.viewsCount} {t.cases.library.views}</span>
              </div>
              {caseItem.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {caseItem.tags.map((tag) => (
                    <Link key={tag.id} href={`/cases/browse?tag=${tag.slug}`} className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] text-charcoal/70 hover:text-ink">#{tag.name}</Link>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
                {user ? (
                  <Button type="button" size="sm" variant={caseItem.bookmarkedByMe ? "primary" : "secondary"} onClick={() => void toggleBookmark()} disabled={bookmarkBusy || caseItem.status !== "published"}>
                    {bookmarkBusy ? <Spinner /> : null}
                    {caseItem.bookmarkedByMe ? t.cases.library.unsave : t.cases.library.save}
                  </Button>
                ) : (
                  <Button href="/sign-in" size="sm" variant="secondary">{t.cases.library.loginToSave}</Button>
                )}
                <button type="button" onClick={() => setShowReport((value) => !value)} className="text-[12px] text-charcoal/60 underline-offset-4 hover:text-ink hover:underline">
                  {t.cases.detail.report}
                </button>
                {caseItem.commentsCount > 0 && (
                  <a href="#discussion" className="ms-auto text-[12px] text-charcoal/65 underline-offset-4 hover:text-ink hover:underline ltr-numeric">
                    {caseItem.commentsCount} · {t.cases.discussion.title}
                  </a>
                )}
              </div>
              {message && <Alert tone="success">{message}</Alert>}
              {error && <Alert tone="error">{error}</Alert>}
              {showReport && <ReportPanel targetType="case" targetId={caseItem.id} onClose={() => setShowReport(false)} />}
            </header>

            <CaseBody caseItem={caseItem} />

            <CaseDiscussion caseId={caseItem.id} initialCount={caseItem.commentsCount} />
          </article>
        ) : null}
      </main>
    </div>
  );
}
