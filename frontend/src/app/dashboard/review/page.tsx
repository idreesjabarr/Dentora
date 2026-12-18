"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { caseReviewApi, casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { CaseStatusBadge } from "@/components/cases/CaseCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { cn } from "@/lib/cn";
import type { CaseReviewerStats, CaseSpecialty, ClinicalCase, PaginationMeta } from "@/lib/types";

export default function CaseReviewQueuePage() {
  const { t, locale } = useI18n();
  const [stats, setStats] = useState<CaseReviewerStats | null>(null);
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [cases, setCases] = useState<ClinicalCase[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [status, setStatus] = useState("pending");
  const [specialty, setSpecialty] = useState("");
  const [assigned, setAssigned] = useState("any");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    casesApi.specialties().then(setSpecialties).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [queue, statResult] = await Promise.all([
        caseReviewApi.queue({ status, specialty: specialty || undefined, assigned: assigned === "me" ? "me" : undefined, q: appliedQ || undefined, page, per_page: 10 }),
        caseReviewApi.stats(),
      ]);
      setCases(queue.cases);
      setMeta(queue.meta);
      setStats(statResult);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, specialty, assigned, appliedQ, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.review.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.review.title}</h2>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label={t.cases.review.stats.pending} value={stats.pending} />
          <StatTile label={t.cases.review.stats.submitted} value={stats.submitted} />
          <StatTile label={t.cases.review.stats.underReview} value={stats.underReview} />
          <StatTile label={t.cases.review.stats.approved} value={stats.approved} />
          <StatTile label={t.cases.review.stats.published} value={stats.published} />
          <StatTile label={t.cases.review.stats.revisionRequested} value={stats.revisionRequested} />
          <StatTile label={t.cases.review.stats.rejected} value={stats.rejected} />
          <StatTile label={t.cases.review.stats.reviewedByMe} value={stats.reviewedByMe} />
        </div>
      )}

      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedQ(q.trim()); }} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <label htmlFor="review-q" className="sr-only">{t.cases.review.filters.searchPlaceholder}</label>
        <input id="review-q" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.cases.review.filters.searchPlaceholder} className={cn(inputClasses, "sm:flex-1")} />
        <Select aria-label={t.cases.review.filters.status} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="sm:w-44">
          <option value="pending">{t.cases.review.filters.pending}</option>
          <option value="all">{t.cases.review.filters.all}</option>
          <option value="submitted">{t.cases.status.submitted}</option>
          <option value="under_review">{t.cases.status.under_review}</option>
          <option value="approved">{t.cases.status.approved}</option>
          <option value="published">{t.cases.status.published}</option>
          <option value="revision_requested">{t.cases.status.revision_requested}</option>
          <option value="rejected">{t.cases.status.rejected}</option>
        </Select>
        <Select aria-label={t.cases.review.filters.assigned} value={assigned} onChange={(event) => { setAssigned(event.target.value); setPage(1); }} className="sm:w-44">
          <option value="any">{t.cases.review.filters.any}</option>
          <option value="me">{t.cases.review.filters.assignedMe}</option>
        </Select>
        <Select aria-label={t.cases.browse.specialty} value={specialty} onChange={(event) => { setSpecialty(event.target.value); setPage(1); }} className="sm:w-44">
          <option value="">{t.cases.browse.allSpecialties}</option>
          {specialties.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
        </Select>
        <Button type="submit" size="sm">{t.common.search}</Button>
      </form>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : cases.length === 0 ? (
        <EmptyState title={t.cases.review.empty} />
      ) : (
        <div className="flex flex-col gap-3">
          {cases.map((item) => (
            <Card key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CaseStatusBadge status={item.status} />
                  {item.specialty && <span className="text-[11px] text-muted">{item.specialty.name}</span>}
                  {item.category && <span className="text-[11px] text-muted">· {item.category.name}</span>}
                </div>
                <h3 className="mt-2 truncate text-[15px] font-medium text-ink" dir="auto">{item.title}</h3>
                <p className="mt-1 text-[11.5px] text-muted">
                  {t.cases.review.author}: {item.author?.name ?? "—"} · {t.cases.status.submitted}: {formatDateTime(item.submittedAt, locale)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button href={`/dashboard/review/${item.id}`} size="sm">{t.common.view}</Button>
              </div>
            </Card>
          ))}
          {meta && (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
              onPage={setPage}
              disabled={loading}
            />
          )}
        </div>
      )}

      <div>
        <Link href="/dashboard/cases" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.authoring.title}</Link>
      </div>
    </div>
  );
}
