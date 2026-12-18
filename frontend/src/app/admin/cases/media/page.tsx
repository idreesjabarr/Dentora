"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { caseAdminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import type { CaseImage, PaginationMeta } from "@/lib/types";

const MEDIA_TYPES = ["intraoral_photo", "extraoral_photo", "periapical_radiograph", "panoramic_radiograph", "bitewing", "cbct", "dental_model", "procedure_photo", "illustration", "diagram"];

export default function AdminMediaPage() {
  const { t, locale } = useI18n();
  const [media, setMedia] = useState<CaseImage[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [status, setStatus] = useState("");
  const [mediaType, setMediaType] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<CaseImage | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await caseAdminApi.media({ status: status || undefined, media_type: mediaType || undefined, page, per_page: 12 });
      setMedia(result.media);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, mediaType, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function confirmRemove() {
    if (!removeTarget) return;
    setBusy(true);
    setError(null);
    try {
      await caseAdminApi.removeMedia(removeTarget.id, reason.trim() || undefined);
      setRemoveTarget(null);
      setReason("");
      setMessage(t.cases.admin.mediaRemoved);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.media}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.mediaSubtitle}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-end sm:p-5">
        <Field label={t.cases.admin.mediaFilters.status} htmlFor="media-status" className="sm:w-48">
          <Select id="media-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">{t.cases.admin.mediaFilters.all}</option>
            <option value="active">{t.cases.admin.mediaFilters.active}</option>
            <option value="removed">{t.cases.admin.mediaFilters.removed}</option>
          </Select>
        </Field>
        <Field label={t.cases.admin.mediaFilters.type} htmlFor="media-type" className="sm:w-56">
          <Select id="media-type" value={mediaType} onChange={(event) => { setMediaType(event.target.value); setPage(1); }}>
            <option value="">{t.cases.admin.mediaFilters.allTypes}</option>
            {MEDIA_TYPES.map((type) => <option key={type} value={type}>{t.cases.mediaTypes[type as keyof typeof t.cases.mediaTypes] ?? type}</option>)}
          </Select>
        </Field>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : media.length === 0 ? (
        <EmptyState title={t.cases.admin.noMedia} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((item) => (
            <Card key={item.id} className="flex flex-col gap-3 p-4">
              {item.status === "active" ? (
                <img src={item.thumbnailUrl} alt={item.caption || ""} loading="lazy" className="h-40 w-full rounded-lg bg-mist object-contain" />
              ) : (
                <div className="flex h-40 items-center justify-center rounded-lg bg-mist text-[12px] text-muted">{t.cases.admin.mediaFilters.removed}</div>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={item.status === "active" ? "dark" : "outline"}>{item.status === "active" ? t.cases.admin.mediaFilters.active : t.cases.admin.mediaFilters.removed}</Badge>
                <Badge>{t.cases.mediaTypes[item.mediaType as keyof typeof t.cases.mediaTypes] ?? item.mediaType}</Badge>
              </div>
              {item.caption && <p className="text-[12.5px] text-ink" dir="auto">{item.caption}</p>}
              <p className="text-[11.5px] text-muted">
                {item.case ? (
                  <Link href={`/cases/${item.case.id}`} className="underline-offset-4 hover:underline">{item.case.title}</Link>
                ) : "—"}
                <br />
                {item.case?.author?.name ?? "—"} · {formatDateTime(item.createdAt, locale)}
              </p>
              {item.status === "active" && (
                <Button type="button" size="sm" variant="secondary" onClick={() => { setRemoveTarget(item); setReason(""); }}>{t.cases.admin.removeMedia}</Button>
              )}
            </Card>
          ))}
        </div>
      )}

      {meta && (
        <Pagination
          currentPage={meta.current_page}
          lastPage={meta.last_page}
          labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
          onPage={setPage}
          disabled={loading}
        />
      )}

      {removeTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-labelledby="remove-media-title">
          <div className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={() => !busy && setRemoveTarget(null)} aria-hidden="true" />
          <div className="relative w-full max-w-md rounded-2xl border border-hairline bg-paper p-6 shadow-2xl">
            <h2 id="remove-media-title" className="text-[16px] font-medium text-ink">{t.cases.admin.removeMedia}</h2>
            <div className="mt-3">
              <Field label={t.cases.admin.removeMediaPrompt} htmlFor="remove-reason">
                <Textarea id="remove-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} dir="auto" />
              </Field>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" size="sm" variant="secondary" onClick={() => setRemoveTarget(null)} disabled={busy}>{t.common.cancel}</Button>
              <Button type="button" size="sm" onClick={() => void confirmRemove()} disabled={busy}>{busy ? <Spinner /> : null}{t.cases.admin.removeMedia}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
