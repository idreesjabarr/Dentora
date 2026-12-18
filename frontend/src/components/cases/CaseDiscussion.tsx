"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import type { CaseCommentItem, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";

export function ReportPanel({ targetType, targetId, onClose }: { targetType: "case" | "comment"; targetId: number; onClose: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("privacy");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await casesApi.report({ target_type: targetType, target_id: targetId, reason, details: details.trim() || undefined });
      setDone(true);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-hairline bg-soft/50 p-4">
        <Alert tone="success">{t.cases.detail.reportSent}</Alert>
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onClose}>{t.common.close}</Button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3 rounded-xl border border-hairline bg-soft/50 p-4">
      <p className="text-[13px] font-medium text-ink">{t.cases.detail.reportTitle}</p>
      {error && <Alert tone="error">{error}</Alert>}
      <label className="flex flex-col gap-1 text-[12px] text-charcoal">
        {t.cases.detail.reportReason}
        <Select value={reason} onChange={(event) => setReason(event.target.value)} aria-label={t.cases.detail.reportReason}>
          {Object.entries(t.cases.detail.reportReasons).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-[12px] text-charcoal">
        {t.cases.detail.reportDetails}
        <Textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={2000} rows={2} aria-label={t.cases.detail.reportDetails} />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? <Spinner /> : null}{t.cases.detail.reportSubmit}</Button>
        <Button type="button" size="sm" variant="secondary" onClick={onClose}>{t.common.cancel}</Button>
      </div>
    </form>
  );
}

export function CaseDiscussion({ caseId, initialCount = 0 }: { caseId: number; initialCount?: number }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [comments, setComments] = useState<CaseCommentItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [count, setCount] = useState(initialCount);

  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState("");
  const [reportTarget, setReportTarget] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (targetPage: number, append = false) => {
    setLoading(true);
    setError(null);
    try {
      const result = await casesApi.comments(caseId, { page: targetPage, per_page: 10 });
      setComments((current) => (append ? [...current, ...result.comments] : result.comments));
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [caseId, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(1);
  }, [load]);

  async function postComment(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setPosting(true);
    setError(null);
    setMessage(null);
    try {
      await casesApi.addComment(caseId, body.trim());
      setBody("");
      setMessage(t.cases.discussion.posted);
      setCount((c) => c + 1);
      await load(1);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setPosting(false);
    }
  }

  async function postReply(parentId: number) {
    if (!replyBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await casesApi.addComment(caseId, replyBody.trim(), parentId);
      setReplyBody("");
      setReplyTo(null);
      setMessage(t.cases.discussion.posted);
      setCount((c) => c + 1);
      await load(1);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(commentId: number) {
    if (!editBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await casesApi.updateComment(commentId, editBody.trim());
      setEditId(null);
      setEditBody("");
      setMessage(t.cases.discussion.updated);
      await load(1);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await casesApi.deleteComment(deleteTarget);
      setDeleteTarget(null);
      setMessage(t.cases.discussion.deleted);
      setCount((c) => Math.max(0, c - 1));
      await load(1);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  function renderComment(comment: CaseCommentItem, isReply = false) {
    const author = comment.author;
    return (
      <li key={comment.id} className={isReply ? "mt-4 border-s border-hairline ps-4" : ""}>
        <div className="flex flex-wrap items-center gap-2">
          {author?.avatarUrl ? (
            <img src={author.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mist text-[11px] font-medium text-charcoal" aria-hidden="true">
              {(author?.name ?? "?").slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="text-[13px] font-medium text-ink">{author?.name ?? "—"}</span>
          {author?.verified && <Badge tone="outline">{t.cases.detail.verified}</Badge>}
          {author?.professionalTitle && <span className="text-[11.5px] text-muted">{author.professionalTitle}</span>}
          <span className="text-[11px] text-muted">{formatDateTime(comment.createdAt, locale)}</span>
          {comment.editedAt && <span className="text-[11px] text-muted">· {t.cases.discussion.edited}</span>}
          {comment.status === "hidden" && <Badge>{t.cases.discussion.hidden}</Badge>}
          {comment.status === "removed" && <Badge>{t.cases.discussion.removed}</Badge>}
        </div>

        {editId === comment.id ? (
          <div className="mt-2 flex flex-col gap-2">
            <Textarea value={editBody} onChange={(event) => setEditBody(event.target.value)} maxLength={2000} rows={2} aria-label={t.cases.discussion.edit} />
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={busy} onClick={() => void saveEdit(comment.id)}>{t.cases.discussion.save}</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => { setEditId(null); setEditBody(""); }}>{t.common.cancel}</Button>
            </div>
          </div>
        ) : (
          <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-6 text-charcoal/85" dir="auto">{comment.body || "—"}</p>
        )}

        {user && comment.status === "published" && editId !== comment.id && (
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-charcoal/65">
            {!isReply && (
              <button type="button" className="hover:text-ink hover:underline" onClick={() => { setReplyTo(replyTo === comment.id ? null : comment.id); setReplyBody(""); }}>
                {t.cases.discussion.reply}
              </button>
            )}
            {comment.canEdit && (
              <button type="button" className="hover:text-ink hover:underline" onClick={() => { setEditId(comment.id); setEditBody(comment.body); }}>
                {t.cases.discussion.edit}
              </button>
            )}
            {comment.canDelete && (
              <button type="button" className="hover:text-ink hover:underline" onClick={() => setDeleteTarget(comment.id)}>
                {t.cases.discussion.delete}
              </button>
            )}
            {author?.id !== user.id && (
              <button type="button" className="hover:text-ink hover:underline" onClick={() => setReportTarget(reportTarget === comment.id ? null : comment.id)}>
                {t.cases.discussion.report}
              </button>
            )}
          </div>
        )}

        {replyTo === comment.id && (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-hairline bg-soft/40 p-3">
            <p className="text-[11.5px] text-muted">{t.cases.discussion.replyingTo} {author?.name}</p>
            <Textarea value={replyBody} onChange={(event) => setReplyBody(event.target.value)} placeholder={t.cases.discussion.placeholder} maxLength={2000} rows={2} aria-label={t.cases.discussion.reply} />
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={busy || !replyBody.trim()} onClick={() => void postReply(comment.id)}>{t.cases.discussion.reply}</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => { setReplyTo(null); setReplyBody(""); }}>{t.cases.discussion.cancelReply}</Button>
            </div>
          </div>
        )}

        {reportTarget === comment.id && (
          <div className="mt-3">
            <ReportPanel targetType="comment" targetId={comment.id} onClose={() => setReportTarget(null)} />
          </div>
        )}

        {comment.replies?.length > 0 && (
          <ul className="mt-1">{comment.replies.map((reply) => renderComment(reply, true))}</ul>
        )}
      </li>
    );
  }

  return (
    <section id="discussion" aria-label={t.cases.discussion.title} className="flex flex-col gap-5 border-t border-hairline pt-8">
      <div>
        <h2 className="text-[19px] font-medium tracking-tight text-ink">{t.cases.discussion.title}</h2>
        <p className="mt-1 text-[12.5px] text-charcoal/65">{t.cases.discussion.subtitle} · {count} {t.cases.discussion.title.toLowerCase()}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {user ? (
        <form onSubmit={(event) => void postComment(event)} className="flex flex-col gap-2">
          <Textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder={t.cases.discussion.placeholder} aria-label={t.cases.discussion.placeholder} maxLength={2000} rows={3} />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={posting || !body.trim()}>
              {posting ? <Spinner /> : null}
              {posting ? t.cases.discussion.posting : t.cases.discussion.post}
            </Button>
          </div>
        </form>
      ) : (
        <p className="rounded-xl border border-hairline bg-soft/50 px-4 py-3 text-[13px] text-charcoal/70">
          <Link href="/sign-in" className="font-medium text-ink underline underline-offset-4">{t.cases.discussion.signIn}</Link>
        </p>
      )}

      {loading && comments.length === 0 ? (
        <div className="flex justify-center py-8 text-charcoal" role="status"><Spinner /></div>
      ) : comments.length === 0 ? (
        <EmptyState title={t.cases.discussion.empty} />
      ) : (
        <ul className="flex flex-col gap-6">{comments.map((comment) => renderComment(comment))}</ul>
      )}

      {meta && meta.current_page < meta.last_page && (
        <div className="flex justify-center">
          <Button type="button" size="sm" variant="secondary" disabled={loading} onClick={() => { const next = page + 1; setPage(next); void load(next, true); }}>
            {loading ? <Spinner /> : null}
            {t.cases.discussion.loadMore}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t.cases.discussion.deleteConfirm}
        confirmLabel={t.cases.discussion.delete}
        cancelLabel={t.common.cancel}
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
