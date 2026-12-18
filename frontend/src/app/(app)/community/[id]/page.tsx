"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, communityApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Comment, Post } from "@/lib/types";
import { CommentItem, PostCard } from "@/components/community/PostCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";

export default function CommunityPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const postId = Number(id);
  const { t } = useI18n();
  const router = useRouter();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const [postResult, commentsResult] = await Promise.all([
        communityApi.post(postId),
        communityApi.comments(postId, { per_page: 50 }),
      ]);
      setPost(postResult);
      setComments(commentsResult.comments);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [postId, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPostError(null);
    setMessage(null);
    if (!body.trim()) return;
    setPosting(true);
    try {
      const created = await communityApi.addComment(postId, body.trim());
      setComments((current) => [...current, created]);
      setPost((current) => (current ? { ...current, commentsCount: current.commentsCount + 1 } : current));
      setBody("");
      setMessage(t.community.detail.commentAdded);
    } catch (err) {
      setPostError(describeApiError(err, t));
    } finally {
      setPosting(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (notFound) {
    return <EmptyState title={t.community.detail.postNotFound} body={t.community.detail.postNotFoundBody} action={<Button href="/community" size="sm" variant="secondary">{t.community.detail.back}</Button>} />;
  }

  if (error || !post) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href="/community" className="text-[13px] font-medium text-charcoal underline-offset-4 hover:underline">{t.community.detail.back}</Link>

      <PostCard
        post={post}
        showDetailLink={false}
        onUpdated={(updated) => setPost(updated)}
        onDeleted={() => { router.push("/community"); }}
      />

      {message && <Alert tone="success">{message}</Alert>}
      {postError && <Alert tone="error">{postError}</Alert>}

      <Card>
        <form onSubmit={(event) => void addComment(event)} className="flex flex-col gap-3">
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t.community.detail.commentPlaceholder}
            aria-label={t.community.detail.commentPlaceholder}
            maxLength={1500}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={posting || !body.trim()}>
              {posting ? <Spinner /> : null}
              {posting ? t.community.detail.sending : t.community.detail.sendComment}
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <p className="eyebrow">{t.community.detail.comments} ({comments.length})</p>
        {comments.length === 0 ? (
          <p className="mt-3 text-[13px] text-charcoal/65">{t.community.detail.noComments}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {comments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                onUpdated={(updated) => setComments((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
                onDeleted={(deletedId) => {
                  setComments((current) => current.filter((item) => item.id !== deletedId));
                  setPost((current) => (current ? { ...current, commentsCount: Math.max(0, current.commentsCount - 1) } : current));
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
