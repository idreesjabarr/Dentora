"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { caseModerationApi } from "@/lib/api";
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
import type { CaseReportItem, ModerationAction, PaginationMeta } from "@/lib/types";

export default function AdminClinicalModerationPage() {
  const { t, locale } = useI18n();
  const [reports, setReports] = useState<CaseReportItem[]>([]);
  const [reportMeta, setReportMeta] = useState<PaginationMeta | null>(null);
  const [actions, setActions] = useState<ModerationAction[]>([]);
  const [actionMeta, setActionMeta] = useState<PaginationMeta | null>(null);
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [actionPage, setActionPage] = useState(1);
  const [note, setNote] = useState<Record<number, string>>({});
  const [reason, setReason] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [r, a] = await Promise.all([
        caseModerationApi.reports({ status: status || undefined, page, per_page: 10 }),
        caseModerationApi.actions({ page: actionPage, per_page: 10 }),
      ]);
      setReports(r.reports);
      setReportMeta(r.meta);
      setActions(a.actions);
      setActionMeta(a.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, page, actionPage, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function updateReport(report: CaseReportItem, next: "reviewed" | "dismissed" | "actioned") {
    setBusy(`report-${report.id}-${next}`);
    setError(null);
    setMessage(null);
    try {
      await caseModerationApi.updateReport(report.id, { status: next, resolution_note: (note[report.id] ?? "").trim() || null });
      setMessage(t.cases.moderation.reportUpdated);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function commentAction(report: CaseReportItem, action: "hide" | "restore" | "remove") {
    if (!report.comment) return;
    setBusy(`comment-${report.comment.id}-${action}`);
    setError(null);
    setMessage(null);
    try {
      await caseModerationApi.commentAction(report.comment.id, action, { reason: (reason[report.id] ?? "").trim() || undefined, report_id: report.id });
      setMessage(t.cases.moderation.actionDone);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.moderation.title}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.moderation.subtitle}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-end sm:p-5">
        <Field label={t.cases.moderation.filters.status} htmlFor="mod-status" className="sm:w-48">
          <Select id="mod-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">{t.cases.moderation.filters.all}</option>
            <option value="open">{t.cases.moderation.filters.open}</option>
            <option value="reviewed">{t.cases.moderation.filters.reviewed}</option>
            <option value="dismissed">{t.cases.moderation.filters.dismissed}</option>
            <option value="actioned">{t.cases.moderation.filters.actioned}</option>
          </Select>
        </Field>
        <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : reports.length === 0 ? (
        <EmptyState title={t.cases.moderation.emptyReports} />
      ) : (
        <div className="flex flex-col gap-4">
          {reports.map((report) => (
            <Card key={report.id} className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={report.status === "open" ? "dark" : "outline"}>{t.cases.moderation.filters[report.status as keyof typeof t.cases.moderation.filters] ?? report.status}</Badge>
                  <Badge>{t.cases.detail.reportReasons[report.reason as keyof typeof t.cases.detail.reportReasons] ?? report.reason}</Badge>
                  {report.clinicalCase && (
                    <Link href={`/cases/${report.clinicalCase.id}`} className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">
                      {t.cases.moderation.caseLabel}: {report.clinicalCase.title}
                    </Link>
                  )}
                </div>
                <span className="text-[11px] text-muted">{formatDateTime(report.createdAt, locale)} · {report.reporter?.name ?? "—"}</span>
              </div>
              {report.details && <p className="rounded-lg bg-soft/70 px-3 py-2 text-[12.5px] text-charcoal" dir="auto">{report.details}</p>}
              {report.comment && (
                <div className="rounded-lg border border-hairline p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{t.cases.moderation.commentLabel} · {report.comment.author?.name ?? "—"} · {report.comment.status}</p>
                  <p className="mt-1.5 whitespace-pre-line text-[13px] text-charcoal/85" dir="auto">{report.comment.body || "—"}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <div className="min-w-48 flex-1">
                      <label htmlFor={`reason-${report.id}`} className="sr-only">{t.cases.moderation.reasonPrompt}</label>
                      <input
                        id={`reason-${report.id}`}
                        value={reason[report.id] ?? ""}
                        onChange={(event) => setReason((r) => ({ ...r, [report.id]: event.target.value }))}
                        placeholder={t.cases.moderation.reasonPrompt}
                        className="h-9 w-full rounded-lg border border-hairline bg-paper px-3 text-[12px]"
                      />
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void commentAction(report, "hide")} disabled={busy !== null}>{t.cases.moderation.hide}</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void commentAction(report, "restore")} disabled={busy !== null}>{t.cases.moderation.restore}</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void commentAction(report, "remove")} disabled={busy !== null}>{t.cases.moderation.remove}</Button>
                  </div>
                </div>
              )}
              {report.status === "open" && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Field label={t.cases.moderation.resolutionNote} htmlFor={`note-${report.id}`} className="flex-1">
                    <Textarea id={`note-${report.id}`} value={note[report.id] ?? ""} onChange={(event) => setNote((n) => ({ ...n, [report.id]: event.target.value }))} rows={2} maxLength={2000} />
                  </Field>
                  <div className="flex flex-wrap gap-2 sm:pb-0.5">
                    <Button type="button" size="sm" variant="secondary" onClick={() => void updateReport(report, "reviewed")} disabled={busy !== null}>{t.cases.moderation.markReviewed}</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void updateReport(report, "dismissed")} disabled={busy !== null}>{t.cases.moderation.markDismissed}</Button>
                    <Button type="button" size="sm" onClick={() => void updateReport(report, "actioned")} disabled={busy !== null}>{t.cases.moderation.markActioned}</Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
          {reportMeta && (
            <Pagination
              currentPage={reportMeta.current_page}
              lastPage={reportMeta.last_page}
              labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
              onPage={setPage}
              disabled={loading}
            />
          )}
        </div>
      )}

      <div>
        <h3 className="text-[17px] font-medium text-ink">{t.cases.moderation.actions}</h3>
        {actions.length === 0 ? (
          <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.moderation.emptyActions}</p>
        ) : (
          <Card className="mt-3">
            <ul className="flex flex-col gap-2">
              {actions.map((action) => (
                <li key={action.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2 text-[12.5px]">
                  <span className="text-ink">{action.action.replace(/_/g, " ")}</span>
                  <span className="text-[11px] text-muted">
                    {action.moderator?.name ?? "—"} · {action.targetType ?? ""} {action.targetId ?? ""} · {formatDateTime(action.createdAt, locale)}
                  </span>
                  {action.reason && <span className="w-full text-[11.5px] text-charcoal/70" dir="auto">{action.reason}</span>}
                </li>
              ))}
            </ul>
            {actionMeta && (
              <div className="mt-4">
                <Pagination
                  currentPage={actionMeta.current_page}
                  lastPage={actionMeta.last_page}
                  labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
                  onPage={setActionPage}
                  disabled={loading}
                />
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
