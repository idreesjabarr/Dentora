"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { notificationsApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { NotificationItem, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function NotificationsPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await notificationsApi.list({ filter, page, per_page: 15 });
      setItems(result.items);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [filter, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function markRead(item: NotificationItem, navigate = false) {
    if (!item.read) {
      setBusy(item.id);
      try {
        await notificationsApi.markRead(item.id);
        setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true, readAt: new Date().toISOString() } : entry)));
      } catch (err) {
        setError(describeApiError(err, t));
        setBusy(null);
        return;
      }
      setBusy(null);
    }
    if (navigate && item.url) router.push(item.url);
  }

  async function markAll() {
    setBusy("all");
    setMessage(null);
    setError(null);
    try {
      const updated = await notificationsApi.markAll();
      setMessage(`${t.notifications.markAllDone} (${updated})`);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  const kinds: Record<string, string> = {
    enrollment: t.notifications.kinds.enrollment,
    announcement: t.notifications.kinds.announcement,
    quiz_result: t.notifications.kinds.quiz_result,
    verification: t.notifications.kinds.verification,
    moderation: t.notifications.kinds.moderation,
    general: t.notifications.kinds.general,
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.notifications.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.notifications.title}</h2>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void markAll()} disabled={busy !== null || loading}>
          {busy === "all" ? <Spinner /> : null}
          {t.notifications.markAllRead}
        </Button>
      </div>

      <div className="flex gap-2" role="tablist" aria-label={t.notifications.title}>
        {(["all", "unread"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => { setFilter(value); setPage(1); }}
            className={cn(
              "rounded-full border px-4 py-2 text-[13px] transition-colors",
              filter === value ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal hover:border-charcoal/40",
            )}
          >
            {value === "all" ? t.notifications.all : t.notifications.unread}
          </button>
        ))}
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : items.length === 0 && !error ? (
        error === null ? <EmptyState title={t.notifications.emptyTitle} body={t.notifications.emptyBody} /> : null
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "rounded-2xl border bg-paper p-4 transition-colors sm:p-5",
                  item.read ? "border-hairline" : "border-charcoal/25 bg-soft/40",
                )}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.read ? "neutral" : "dark"}>{kinds[item.kind] ?? t.notifications.kinds.general}</Badge>
                      <span className="text-[11.5px] text-muted">{formatDateTime(item.createdAt, locale)}</span>
                    </div>
                    <p className="mt-2 text-[14px] font-medium text-ink">{item.title}</p>
                    <p className="mt-1 text-[13px] leading-6 text-charcoal/70">{item.body}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!item.read && (
                      <Button type="button" size="sm" variant="secondary" onClick={() => void markRead(item)} disabled={busy === item.id}>
                        {busy === item.id ? <Spinner /> : null}
                        {t.notifications.markRead}
                      </Button>
                    )}
                    {item.url && (
                      <Button type="button" size="sm" onClick={() => void markRead(item, true)} disabled={busy === item.id}>
                        {t.notifications.open}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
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
