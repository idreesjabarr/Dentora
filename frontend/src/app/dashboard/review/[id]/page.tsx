"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { caseAdminApi, caseAuthoringApi, caseReviewApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { CaseBody } from "@/components/cases/CaseBody";
import { CaseDifficultyBadge, CaseStatusBadge } from "@/components/cases/CaseCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import type { ClinicalCaseDetail } from "@/lib/types";

type PendingAction = "start" | "revision" | "approve" | "reject" | "publish" | "unpublish" | "archive" | null;

export default function CaseReviewDetailPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [caseItem, setCaseItem] = useState<ClinicalCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);
  const [busy, setBusy] = useState(false);
  const [reviewers, setReviewers] = useState<Array<{ id: number; name: string; email: string; specialisation: string | null }>>([]);
  const [reviewerId, setReviewerId] = useState("");
  const [assignBusy, setAssignBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await caseReviewApi.show(id);
      setCaseItem(detail);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const canManageAll = Boolean(user?.permissions.includes("cases.manage_all"));

  useEffect(() => {
    if (!canManageAll) return;
    caseAdminApi.reviewers().then(setReviewers).catch(() => undefined);
  }, [canManageAll]);

  async function runAction(action: Exclude<PendingAction, null>) {
    if (!caseItem) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      switch (action) {
        case "start":
          await caseReviewApi.start(caseItem.id);
          break;
        case "revision":
          await caseReviewApi.requestRevision(caseItem.id, comment.trim());
          break;
        case "approve":
          await caseReviewApi.approve(caseItem.id, comment.trim() || undefined);
          break;
        case "reject":
          await caseReviewApi.reject(caseItem.id, reason.trim() || comment.trim());
          break;
        case "publish":
          await caseReviewApi.publish(caseItem.id);
          break;
        case "unpublish":
          await caseReviewApi.unpublish(caseItem.id);
          break;
        case "archive":
          await caseAuthoringApi.archive(caseItem.id);
          break;
      }
      setComment("");
      setReason("");
      setPending(null);
      setMessage(t.cases.review.actions.done);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  function requestAction(action: Exclude<PendingAction, null>) {
    if (action === "revision" && !comment.trim()) {
      setError(t.cases.review.actions.revisionComment);
      return;
    }
    if (action === "reject" && !reason.trim()) {
      setError(t.cases.review.actions.rejectReason);
      return;
    }
    setPending(action);
  }

  async function addNote(event: FormEvent) {
    event.preventDefault();
    if (!caseItem || !note.trim()) return;
    setNoteBusy(true);
    setError(null);
    try {
      await caseReviewApi.note(caseItem.id, note.trim());
      setNote("");
      setMessage(t.cases.review.noteSaved);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setNoteBusy(false);
    }
  }

  async function assign() {
    if (!caseItem || !reviewerId) return;
    setAssignBusy(true);
    setError(null);
    try {
      await caseReviewApi.assign(caseItem.id, Number(reviewerId));
      setMessage(t.cases.review.assignDone);
      setReviewerId("");
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setAssignBusy(false);
    }
  }

  if (loading && !caseItem) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error && !caseItem) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error}</Alert>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button>
          <Button href="/dashboard/review" size="sm" variant="secondary">{t.cases.review.queue}</Button>
        </div>
      </div>
    );
  }

  if (!caseItem) return null;

  const status = caseItem.status;
  const canReviewNow = caseItem.permissions.canReview && (status === "submitted" || status === "under_review");
  const canStart = caseItem.permissions.canReview && status === "submitted";
  const canPublish = caseItem.permissions.canPublish && status === "approved";
  const canUnpublish = caseItem.permissions.canPublish && status === "published";
  const canArchive = caseItem.permissions.canArchive && status !== "archived";
  const history = caseItem.reviewHistory ?? [];
  const confirmLabel = pending ? (pending === "publish" ? t.cases.review.actions.publish : pending === "approve" ? t.cases.review.actions.approve : pending === "revision" ? t.cases.review.actions.requestRevision : pending === "reject" ? t.cases.review.actions.reject : pending === "start" ? t.cases.review.actions.start : pending === "unpublish" ? t.cases.review.actions.unpublish : t.cases.review.actions.archive) : "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/review" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">← {t.cases.review.queue}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <CaseStatusBadge status={status} />
          {caseItem.specialty && <Badge tone="dark">{caseItem.specialty.name}</Badge>}
          {caseItem.category && <Badge>{caseItem.category.name}</Badge>}
          <CaseDifficultyBadge difficulty={caseItem.difficulty} />
        </div>
      </div>

      <div>
        <h2 className="text-balance text-2xl font-medium tracking-tight text-ink" dir="auto">{caseItem.title || "—"}</h2>
        <p className="mt-1.5 text-[12.5px] text-muted">
          {t.cases.review.author}: {caseItem.author?.name ?? "—"} · {t.cases.status.submitted}: {formatDateTime(caseItem.submittedAt, locale)}
          {caseItem.publishedAt ? ` · ${t.cases.detail.publishedOn}: ${formatDateTime(caseItem.publishedAt, locale)}` : ""}
        </p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <div className="rounded-2xl border border-hairline bg-paper p-5 sm:p-8">
            <CaseBody caseItem={caseItem} />
          </div>

          <Card>
            <h3 className="text-[15px] font-medium text-ink">{t.cases.review.internalNotes}</h3>
            <p className="mt-1 text-[12px] text-muted">{t.cases.review.internalNotesHint}</p>
            <form onSubmit={(event) => void addNote(event)} className="mt-4 flex flex-col gap-2">
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.cases.review.notePlaceholder} aria-label={t.cases.review.notePlaceholder} rows={3} maxLength={4000} />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={noteBusy || !note.trim()}>{noteBusy ? <Spinner /> : null}{t.cases.review.addNote}</Button>
              </div>
            </form>
          </Card>
        </div>

        <aside className="flex flex-col gap-5">
          <Card>
            <h3 className="text-[14px] font-medium text-ink">{t.cases.review.privacyDeclaration}</h3>
            {caseItem.consentConfirmed ? (
              <div className="mt-3">
                <p className="text-[12.5px] text-charcoal">{t.cases.review.privacyConfirmed}</p>
                <p className="mt-1 text-[11px] text-muted">{formatDateTime(caseItem.consentConfirmedAt, locale)}</p>
              </div>
            ) : (
              <p className="mt-3 text-[12.5px] text-charcoal">{t.cases.review.privacyMissing}</p>
            )}
          </Card>

          <Card>
            <h3 className="text-[14px] font-medium text-ink">{t.cases.review.actions.title}</h3>
            <div className="mt-3 flex flex-col gap-3">
              {canStart && (
                <Button type="button" size="sm" onClick={() => requestAction("start")}>{t.cases.review.actions.start}</Button>
              )}
              {canReviewNow && (
                <>
                  <Field label={t.cases.review.actions.comment} htmlFor="review-comment">
                    <Textarea id="review-comment" value={comment} onChange={(event) => setComment(event.target.value)} rows={2} maxLength={4000} placeholder={t.cases.review.actions.revisionComment} />
                  </Field>
                  <Field label={t.cases.review.actions.rejectReason} htmlFor="review-reason">
                    <Textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={2000} />
                  </Field>
                  <div className="flex flex-col gap-2">
                    <Button type="button" size="sm" variant="secondary" onClick={() => requestAction("revision")}>{t.cases.review.actions.requestRevision}</Button>
                    <Button type="button" size="sm" onClick={() => requestAction("approve")}>{t.cases.review.actions.approve}</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => requestAction("reject")}>{t.cases.review.actions.reject}</Button>
                  </div>
                </>
              )}
              {canPublish && <Button type="button" size="sm" onClick={() => requestAction("publish")}>{t.cases.review.actions.publish}</Button>}
              {canUnpublish && <Button type="button" size="sm" variant="secondary" onClick={() => requestAction("unpublish")}>{t.cases.review.actions.unpublish}</Button>}
              {canArchive && <Button type="button" size="sm" variant="ghost" onClick={() => requestAction("archive")}>{t.cases.review.actions.archive}</Button>}
              {!canStart && !canReviewNow && !canPublish && !canUnpublish && !canArchive && (
                <p className="text-[12px] text-muted">{t.cases.status[status]}</p>
              )}
            </div>
          </Card>

          <Card>
            <h3 className="text-[14px] font-medium text-ink">{t.cases.review.assignedTo}</h3>
            {(caseItem.assignedReviewers ?? []).length === 0 ? (
              <p className="mt-2 text-[12px] text-muted">{t.cases.review.noReviewers}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-[12.5px] text-charcoal">
                {(caseItem.assignedReviewers ?? []).map((reviewer) => <li key={reviewer.id}>{reviewer.name}</li>)}
              </ul>
            )}
            {canManageAll && (
              <div className="mt-3 flex flex-col gap-2">
                <Select aria-label={t.cases.review.assign} value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} className="h-9 text-[12px]">
                  <option value="">{t.cases.review.assignPlaceholder}</option>
                  {reviewers.map((reviewer) => (
                    <option key={reviewer.id} value={reviewer.id}>
                      {reviewer.name}{reviewer.specialisation ? ` — ${reviewer.specialisation}` : ""}
                    </option>
                  ))}
                </Select>
                <Button type="button" size="sm" variant="secondary" onClick={() => void assign()} disabled={assignBusy || !reviewerId}>
                  {assignBusy ? <Spinner /> : null}
                  {t.cases.review.assign}
                </Button>
              </div>
            )}
          </Card>

          <Card>
            <h3 className="text-[14px] font-medium text-ink">{t.cases.review.history}</h3>
            {history.length === 0 ? (
              <p className="mt-2 text-[12px] text-muted">{t.cases.review.historyEmpty}</p>
            ) : (
              <ol className="mt-3 flex flex-col gap-3">
                {history.map((entry) => (
                  <li key={entry.id} className="border-s border-hairline ps-3">
                    <p className="text-[12.5px] font-medium text-ink">
                      {entry.action.replace(/_/g, " ")}
                      {entry.isInternal && <span className="ms-2 text-[10.5px] text-muted">· {t.cases.review.internalNotes}</span>}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {entry.reviewer?.name ?? "—"} · {formatDateTime(entry.createdAt, locale)}
                    </p>
                    {entry.comment && <p className="mt-1 whitespace-pre-line text-[12px] leading-5 text-charcoal/80" dir="auto">{entry.comment}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </aside>
      </div>

      {history.length === 0 && (
        <EmptyState title={t.cases.review.historyEmpty} />
      )}

      <ConfirmDialog
        open={pending !== null}
        title={confirmLabel}
        confirmLabel={confirmLabel}
        cancelLabel={t.common.cancel}
        busy={busy}
        onConfirm={() => { if (pending) void runAction(pending); }}
        onCancel={() => setPending(null)}
      />

      <button type="button" className="sr-only" onClick={() => router.refresh()}>refresh</button>
    </div>
  );
}
