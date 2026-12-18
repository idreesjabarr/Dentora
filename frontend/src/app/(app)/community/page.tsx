"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { communityApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, PaginationMeta, Post } from "@/lib/types";
import { PostCard } from "@/components/community/PostCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/cn";

export default function CommunityFeedPage() {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [body, setBody] = useState("");
  const [postCategory, setPostCategory] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await communityApi.posts({ q: appliedQ || undefined, category: category || undefined, sort, page, per_page: 10 });
      setPosts(result.posts);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [appliedQ, category, sort, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    communityApi.categories().then(setCategories).catch(() => undefined);
  }, []);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
  }

  async function createPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPostError(null);
    setMessage(null);
    if (!body.trim()) {
      setPostError(t.auth.signUp.validationRequired);
      return;
    }
    setPosting(true);
    try {
      await communityApi.createPost({ body: body.trim(), category_id: postCategory ? Number(postCategory) : null }, image);
      setBody("");
      setPostCategory("");
      setImage(null);
      if (fileRef.current) fileRef.current.value = "";
      setMessage(t.community.feed.posted);
      setPage(1);
      await load();
    } catch (err) {
      setPostError(describeApiError(err, t));
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.community.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.community.title}</h2>
      </div>

      <Card>
        <form onSubmit={(event) => void createPost(event)} className="flex flex-col gap-3">
          {postError && <Alert tone="error">{postError}</Alert>}
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t.community.feed.createPlaceholder}
            aria-label={t.community.feed.createPlaceholder}
            maxLength={3000}
            className="min-h-28"
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Select aria-label={t.community.feed.category} value={postCategory} onChange={(event) => setPostCategory(event.target.value)} className="h-10 sm:w-52">
              <option value="">{t.community.feed.noCategory}</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-charcoal">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImage(event.target.files?.[0] ?? null)} className="sr-only" />
              <span className="rounded-full border border-hairline px-3 py-1.5 hover:border-charcoal/40">{image ? image.name : t.community.feed.image}</span>
            </label>
            {image && (
              <button type="button" onClick={() => { setImage(null); if (fileRef.current) fileRef.current.value = ""; }} className="text-[12px] text-charcoal/65 underline-offset-4 hover:underline">
                {t.community.feed.removeImage}
              </button>
            )}
            <Button type="submit" size="sm" disabled={posting} className="sm:ms-auto">
              {posting ? <Spinner /> : null}
              {posting ? t.community.feed.posting : t.community.feed.post}
            </Button>
          </div>
        </form>
      </Card>

      <form onSubmit={submitSearch} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t.community.feed.searchPlaceholder}
          aria-label={t.community.feed.searchPlaceholder}
          className={cn(inputClasses, "sm:flex-1")}
        />
        <Select aria-label={t.common.category} value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="sm:w-52">
          <option value="">{t.common.allCategories}</option>
          {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
        </Select>
        <Select aria-label={t.common.status} value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className="sm:w-44">
          <option value="latest">{t.community.feed.sortLatest}</option>
          <option value="popular">{t.community.feed.sortPopular}</option>
        </Select>
        <Button type="submit" size="sm">{t.common.search}</Button>
      </form>

      {message && <Alert tone="success">{message}</Alert>}
      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : posts.length === 0 && !error ? (
        <EmptyState title={t.community.feed.empty} body={t.community.feed.emptyBody} />
      ) : (
        <>
          <div className="flex flex-col gap-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onUpdated={(updated) => setPosts((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
                onDeleted={(id) => setPosts((current) => current.filter((item) => item.id !== id))}
              />
            ))}
          </div>
          {meta && (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
              onPage={setPage}
              disabled={loading}
            />
          )}
        </>
      )}
    </div>
  );
}
