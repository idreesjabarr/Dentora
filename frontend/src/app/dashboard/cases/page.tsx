"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { caseAuthoringApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { CaseStatusBadge } from "@/components/cases/CaseCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { cn } from "@/lib/cn";
import type { CaseAuthorStats, ClinicalCase, PaginationMeta } from "@/lib/types";

export default function MyCasesPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const [cases, setCases] = useState<ClinicalCase[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [stats, setStats] = useState<CaseAuthorStats | null>(null);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicalCase | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canAuthor = Boolean(user && (user.permissions.includes("cases.author") || user.permissions.includes("cases.manage_all") || user.accountType !== "student" || user.roles.some((r) => r.slug === "instructor" || r.slug === "dentist")));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, statResult] = await Promise.all([
        caseAuthoringApi.mine({ status: status || undefined, q: appliedQ || undefined, page, per_page: 10 }),
        caseAuthoringApi.stats(),
      ]);
      setCases(list.cases);
      setMeta(list.meta);
      setStats(statResult);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, appliedQ, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await caseAuthoringApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setMessage(t.cases.admin.deleted);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setDeleting(false);
    }
  }

  async function archive(target: ClinicalCase) {
    setBusy(target.id);
    setError(null);
    try {
      await caseAuthoringApi.archive(target.id);
      setMessage(t.cases.authoring.archived);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function restore(target: ClinicalCase) {
    setBusy(target.id);
    setError(null);
    try {
      await caseAuthoringApi.restore(target.id);
      setMessage(t.cases.authoring.restored);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.cases.authoring.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.authoring.title}</h2>
        </div>
        <Button href="/dashboard/cases/new" size="sm">{t.cases.authoring.newCase}</Button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label={t.cases.authoring.total} value={stats.total} />
          <StatTile label={t.cases.authoring.published} value={stats.published} />
          <StatTile label={t.cases.authoring.drafts} value={stats.drafts} />
          <StatTile label={t.cases.authoring.pending} value={stats.pending} />
          <StatTile label={t.cases.authoring.approved} value={stats.approved} />
          <StatTile label={t.cases.authoring.revision} value={stats.revisionRequested} />
          <StatTile label={t.cases.authoring.rejected} value={stats.rejected} />
          <StatTile label={t.cases.authoring.archivedLabel} value={stats.archived} />
        </div>
      )}

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedQ(q.trim()); }} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <label htmlFor="my-cases-q" className="sr-only">{t.cases.browse.title}</label>
        <input id="my-cases-q" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.cases.browse.title} className={cn(inputClasses, "sm:flex-1")} />
        <label htmlFor="my-cases-status" className="sr-only">{t.common.status}</label>
        <Select id="my-cases-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="sm:w-48">
          <option value="">{t.common.allStatuses}</option>
          {(["draft", "submitted", "under_review", "revision_requested", "approved", "published", "rejected", "archived"] as const).map((value) => (
            <option key={value} value={value}>{t.cases.status[value]}</option>
          ))}
        </Select>
        <Button type="submit" size="sm">{t.common.search}</Button>
      </form>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : cases.length === 0 ? (
        <EmptyState title={t.cases.authoring.empty} body={t.cases.authoring.emptyBody} action={<Button href="/dashboard/cases/new" size="sm">{t.cases.authoring.newCase}</Button>} />
      ) : (
        <div className="flex flex-col gap-3">
          {cases.map((item) => {
            const title = item.title || "—";
            const editable = ["draft", "revision_requested", "rejected"].includes(item.status);
            const canDelete = item.status === "draft";
            return (
              <Card key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CaseStatusBadge status={item.status} />
                    {item.specialty && <span className="text-[11px] text-muted">{item.specialty.name}</span>}
                    {item.isFeatured && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] text-paper">{t.cases.admin.featured}</span>}
                  </div>
                  <h3 className="mt-2 truncate text-[15px] font-medium text-ink" dir="auto">
                    {item.status === "published" ? <Link href={`/cases/${item.id}`} className="underline-offset-4 hover:underline">{title}</Link> : title}
                  </h3>
                  <p className="mt-1 text-[11.5px] text-muted">{t.cases.authoring.savedAt}: {formatDateTime(item.updatedAt, locale)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {editable && <Button href={`/dashboard/cases/${item.id}/edit`} size="sm">{t.cases.authoring.edit}</Button>}
                  {item.status === "published" && <Button href={`/cases/${item.id}`} size="sm" variant="secondary">{t.cases.library.openCase}</Button>}
                  {item.status !== "draft" && <Button href={`/dashboard/cases/${item.id}/preview`} size="sm" variant="secondary">{t.cases.authoring.previewAction}</Button>}
                  {canDelete && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => setDeleteTarget(item)}>{t.cases.authoring.delete}</Button>
                  )}
                  {item.status !== "archived" && item.status !== "published" && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => void archive(item)} disabled={busy === item.id}>{t.cases.authoring.archive}</Button>
                  )}
                  {item.status === "archived" && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => void restore(item)} disabled={busy === item.id}>{t.cases.authoring.restore}</Button>
                  )}
                </div>
              </Card>
            );
          })}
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

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t.cases.authoring.deleteConfirm}
        confirmLabel={t.cases.authoring.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
