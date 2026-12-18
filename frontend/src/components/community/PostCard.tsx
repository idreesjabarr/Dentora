"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { communityApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Comment, Post } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { ChatIcon, HeartIcon } from "@/components/dashboard/icons";
import { cn } from "@/lib/cn";

const REASONS = ["spam", "abuse", "inappropriate", "misinformation", "other"] as const;

function ReportBox({ targetType, targetId, onDone }: { targetType: "post" | "comment"; targetId: number; onDone: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<string>("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await communityApi.report({ reportable_type: targetType, reportable_id: targetId, reason, details: details.trim() || undefined });
      onDone();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3 flex flex-col gap-3 rounded-xl border border-hairline bg-soft/50 p-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.community.feed.reportReason} htmlFor={`report-reason-${targetType}-${targetId}`}>
          <Select id={`report-reason-${targetType}-${targetId}`} value={reason} onChange={(event) => setReason(event.target.value)} className="h-9 text-[12.5px]">
            {REASONS.map((value) => <option key={value} value={value}>{t.community.reasons[value]}</option>)}
          </Select>
        </Field>
        <Field label={t.community.feed.reportDetails} htmlFor={`report-details-${targetType}-${targetId}`}>
          <input id={`report-details-${targetType}-${targetId}`} value={details} onChange={(event) => setDetails(event.target.value)} className="h-9 w-full rounded-lg border border-hairline bg-paper px-3 text-[12.5px] text-ink focus:border-charcoal focus:outline-none" maxLength={1000} />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="secondary" disabled={busy}>{busy ? <Spinner /> : null}{t.community.feed.sendReport}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} disabled={busy}>{t.common.cancel}</Button>
      </div>
    </form>
  );
}

export function AuthorLine({ author, createdAt, editedAt }: { author: Post["author"]; createdAt: string | null; editedAt?: string | null }) {
  const { t, locale } = useI18n();
  if (!author) return null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-hairline bg-mist text-[12px] font-medium text-charcoal">
        {author.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={author.avatarUrl} alt={author.name} className="h-full w-full object-cover" />
        ) : author.name.slice(0, 1)}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {author.username ? (
            <Link href={`/u/${author.username}`} className="truncate text-[13.5px] font-medium text-ink underline-offset-4 hover:underline">{author.name}</Link>
          ) : (
            <span className="truncate text-[13.5px] font-medium text-ink">{author.name}</span>
          )}
          {author.verified && <Badge tone="dark">{t.publicProfile.verified}</Badge>}
        </div>
        <p className="truncate text-[11.5px] text-muted">
          {author.professionalTitle ? `${author.professionalTitle} · ` : ""}{formatDateTime(createdAt, locale)}{editedAt ? ` · ${t.community.feed.edited}` : ""}
        </p>
      </div>
    </div>
  );
}

export function PostCard({ post, onUpdated, onDeleted, showDetailLink = true }: { post: Post; onUpdated: (post: Post) => void; onDeleted: (id: number) => void; showDetailLink?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(post.body);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function toggleLike() {
    if (!user || busy) return;
    setBusy("like");
    setError(null);
    try {
      const result = post.likedByMe ? await communityApi.unlike(post.id) : await communityApi.like(post.id);
      onUpdated({ ...post, likedByMe: result.liked, likesCount: result.likesCount });
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("edit");
    setError(null);
    try {
      const updated = await communityApi.updatePost(post.id, { body: body.trim() });
      onUpdated(updated);
      setEditing(false);
      setMessage(t.community.feed.updated);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removePost() {
    setBusy("delete");
    setError(null);
    try {
      await communityApi.deletePost(post.id);
      setConfirmDelete(false);
      onDeleted(post.id);
    } catch (err) {
      setError(describeApiError(err, t));
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <article className="rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {message && <Alert tone="success" className="mb-3">{message}</Alert>}
      <div className="flex items-start justify-between gap-3">
        <AuthorLine author={post.author} createdAt={post.createdAt} editedAt={post.editedAt} />
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {post.category && <Badge tone="outline">{post.category.name}</Badge>}
          {post.status === "hidden" && <Badge tone="dark">{t.community.feed.hidden}</Badge>}
        </div>
      </div>

      {editing ? (
        <form onSubmit={(event) => void saveEdit(event)} className="mt-4 flex flex-col gap-3">
          <Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={3000} aria-label={t.community.feed.edit} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy === "edit"}>{busy === "edit" ? <Spinner /> : null}{t.community.feed.save}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setBody(post.body); }}>{t.common.cancel}</Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-7 text-charcoal/85">{post.body}</p>
      )}

      {post.imageUrl && (
        <div className="mt-4 overflow-hidden rounded-xl border border-hairline bg-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt={t.community.title} className="max-h-[28rem] w-full object-contain" />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
        <button
          type="button"
          onClick={() => void toggleLike()}
          disabled={busy === "like"}
          aria-pressed={post.likedByMe}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] transition-colors",
            post.likedByMe ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal hover:border-charcoal/40",
          )}
        >
          <HeartIcon className="h-3.5 w-3.5" />
          <span className="ltr-numeric">{post.likesCount}</span>
          <span>{t.community.feed.like}</span>
        </button>

        {showDetailLink ? (
          <Link href={`/community/${post.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1.5 text-[12.5px] text-charcoal hover:border-charcoal/40">
            <ChatIcon className="h-3.5 w-3.5" />
            <span className="ltr-numeric">{post.commentsCount}</span>
            <span>{t.community.feed.comment}</span>
          </Link>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1.5 text-[12.5px] text-charcoal">
            <ChatIcon className="h-3.5 w-3.5" />
            <span className="ltr-numeric">{post.commentsCount}</span>
          </span>
        )}

        <div className="ms-auto flex items-center gap-1.5">
          {post.canEdit && !editing && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>{t.community.feed.edit}</Button>
          )}
          {post.canDelete && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-charcoal/70">{t.community.feed.delete}</Button>
          )}
          {!post.isOwner && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setReporting((value) => !value)} className="text-charcoal/70">{t.community.feed.report}</Button>
          )}
        </div>
      </div>

      {reporting && (
        <ReportBox
          targetType="post"
          targetId={post.id}
          onDone={() => { setReporting(false); setMessage(t.community.feed.reported); }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={t.common.deleteConfirmTitle}
        body={t.common.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removePost()}
        onCancel={() => setConfirmDelete(false)}
      />
    </article>
  );
}

export function CommentItem({ comment, onUpdated, onDeleted }: { comment: Comment; onUpdated: (comment: Comment) => void; onDeleted: (id: number) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(comment.body);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("edit");
    setError(null);
    try {
      onUpdated(await communityApi.updateComment(comment.id, body.trim()));
      setEditing(false);
      setMessage(t.community.detail.commentUpdated);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeComment() {
    setBusy("delete");
    setError(null);
    try {
      await communityApi.deleteComment(comment.id);
      setConfirmDelete(false);
      onDeleted(comment.id);
    } catch (err) {
      setError(describeApiError(err, t));
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <li className="rounded-xl border border-hairline bg-paper p-4">
      {error && <Alert tone="error" className="mb-2">{error}</Alert>}
      {message && <Alert tone="success" className="mb-2">{message}</Alert>}
      <div className="flex items-start justify-between gap-3">
        <AuthorLine author={comment.author} createdAt={comment.createdAt} editedAt={comment.editedAt} />
        {comment.status === "hidden" && <Badge tone="dark">{t.community.feed.hidden}</Badge>}
      </div>

      {editing ? (
        <form onSubmit={(event) => void saveEdit(event)} className="mt-3 flex flex-col gap-2">
          <Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={1500} aria-label={t.community.feed.edit} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy === "edit"}>{busy === "edit" ? <Spinner /> : null}{t.community.feed.save}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setBody(comment.body); }}>{t.common.cancel}</Button>
          </div>
        </form>
      ) : (
        <p className="mt-2.5 whitespace-pre-wrap text-[13px] leading-6 text-charcoal/85">{comment.body}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
        {comment.canEdit && !editing && <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>{t.community.feed.edit}</Button>}
        {comment.canDelete && <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-charcoal/70">{t.community.feed.delete}</Button>}
        {!comment.isOwner && <Button type="button" size="sm" variant="ghost" onClick={() => setReporting((value) => !value)} className="text-charcoal/70">{t.community.feed.report}</Button>}
      </div>

      {reporting && (
        <ReportBox targetType="comment" targetId={comment.id} onDone={() => { setReporting(false); setMessage(t.community.feed.reported); }} />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title={t.common.deleteConfirmTitle}
        body={t.common.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removeComment()}
        onCancel={() => setConfirmDelete(false)}
      />
    </li>
  );
}
