"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { caseAdminApi, caseAuthoringApi, casesApi } from "@/lib/api";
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
import { cn } from "@/lib/cn";
import type { CaseSpecialty, ClinicalCase, PaginationMeta } from "@/lib/types";

export default function AdminCasesPage() {
  const { t, locale } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [cases, setCases] = useState<ClinicalCase[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [status, setStatus] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [featured, setFeatured] = useState("");
  const [author, setAuthor] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    casesApi.specialties().then(setSpecialties).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await caseAdminApi.cases({
        status: status || undefined,
        specialty: specialty || undefined,
        featured: featured || undefined,
        author: author.trim() || undefined,
        q: appliedQ || undefined,
        page,
        per_page: 12,
      });
      setCases(result.cases);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, specialty, featured, author, appliedQ, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function toggleFeature(item: ClinicalCase) {
    setBusy(item.id);
    setError(null);
    setMessage(null);
    try {
      await caseAdminApi.feature(item.id, !item.isFeatured);
      setMessage(item.isFeatured ? t.cases.admin.unfeaturedDone : t.cases.admin.featuredDone);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function archive(item: ClinicalCase) {
    setBusy(item.id);
    setError(null);
    try {
      await caseAuthoringApi.archive(item.id);
      setMessage(t.cases.authoring.archived);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.cases.admin.title}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.cases}</h2>
          <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.casesSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href="/admin/cases/analytics" size="sm" variant="secondary">{t.cases.admin.analytics}</Button>
          <Button href="/admin/cases/moderation" size="sm" variant="secondary">{t.cases.moderation.title}</Button>
        </div>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedQ(q.trim()); }} className="grid gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <label htmlFor="admin-cases-q" className="sr-only">{t.cases.admin.filters.searchPlaceholder}</label>
        <input id="admin-cases-q" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.cases.admin.filters.searchPlaceholder} className={cn(inputClasses, "lg:col-span-2")} />
        <Select aria-label={t.cases.admin.filters.status} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">{t.cases.admin.filters.allStatuses}</option>
          {(["draft", "submitted", "under_review", "revision_requested", "approved", "published", "rejected", "archived"] as const).map((value) => (
            <option key={value} value={value}>{t.cases.status[value]}</option>
          ))}
        </Select>
        <Select aria-label={t.cases.admin.filters.specialty} value={specialty} onChange={(event) => { setSpecialty(event.target.value); setPage(1); }}>
          <option value="">{t.cases.browse.allSpecialties}</option>
          {specialties.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
        </Select>
        <Select aria-label={t.cases.admin.filters.featured} value={featured} onChange={(event) => { setFeatured(event.target.value); setPage(1); }}>
          <option value="">{t.cases.admin.filters.all}</option>
          <option value="true">{t.cases.admin.filters.featuredOnly}</option>
          <option value="false">{t.cases.admin.filters.nonFeatured}</option>
        </Select>
        <label htmlFor="admin-cases-author" className="sr-only">{t.cases.admin.filters.author}</label>
        <input id="admin-cases-author" value={author} onChange={(event) => setAuthor(event.target.value)} placeholder={t.cases.admin.filters.author} className={inputClasses} />
        <Button type="submit" size="sm" className="lg:col-span-1">{t.common.search}</Button>
      </form>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : cases.length === 0 ? (
        <EmptyState title={t.cases.admin.empty} />
      ) : (
        <div className="flex flex-col gap-3">
          {cases.map((item) => (
            <Card key={item.id} className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CaseStatusBadge status={item.status} />
                    {item.isFeatured && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] text-paper">{t.cases.admin.featured}</span>}
                    {item.specialty && <span className="text-[11px] text-muted">{item.specialty.name}</span>}
                  </div>
                  <h3 className="mt-2 text-[15px] font-medium text-ink" dir="auto">
                    {item.status === "published" ? <Link href={`/cases/${item.id}`} className="underline-offset-4 hover:underline">{item.title}</Link> : item.title}
                  </h3>
                  <p className="mt-1 text-[11.5px] text-muted">
                    {t.cases.admin.table.author}: {item.author?.name ?? "—"} · {t.cases.admin.table.views}: <span className="ltr-numeric">{item.viewsCount}</span>
                    {" "}· {t.cases.admin.table.images}: <span className="ltr-numeric">{item.imagesCount}</span>
                    {" "}· {t.cases.admin.table.updated}: {formatDateTime(item.updatedAt, locale)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {item.status !== "draft" && (
                    <Button href={`/dashboard/review/${item.id}`} size="sm" variant="secondary">{t.cases.admin.openReview}</Button>
                  )}
                  {item.status === "published" && (
                    <Button type="button" size="sm" variant={item.isFeatured ? "primary" : "secondary"} onClick={() => void toggleFeature(item)} disabled={busy === item.id}>
                      {item.isFeatured ? t.cases.admin.unfeature : t.cases.admin.feature}
                    </Button>
                  )}
                  {item.status !== "archived" && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => void archive(item)} disabled={busy === item.id}>{t.cases.review.actions.archive}</Button>
                  )}
                </div>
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
    </div>
  );
}
