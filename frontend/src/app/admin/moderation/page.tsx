"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { moderationApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { ContentReport, ModerationAction, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AdminModerationPage() {
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<"reports" | "actions">("reports");
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [reportMeta, setReportMeta] = useState<PaginationMeta | null>(null);
  const [actions, setActions] = useState<ModerationAction[]>([]);
  const [actionMeta, setActionMeta] = useState<PaginationMeta | null>(null);
  const [statusFilter, setStatusFilter] = useState("open");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "reports") {
        const result = await moderationApi.reports({ status: statusFilter || undefined, page, per_page: 10 });
        setReports(result.reports);
        setReportMeta(result.meta);
      } else {
        const result = await moderationApi.actions({ page, per_page: 15 });
        setActions(result.actions);
        setActionMeta(result.meta);
      }
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function updateReport(report: ContentReport, status: "reviewed" | "dismissed" | "actioned") {
    setBusy(`report-${report.id}-${status}`);
    setMessage(null);
    setError(null);
    try {
      await moderationApi.updateReport(report.id, { status, resolution_note: notes[report.id]?.trim() || null });
      setMessage(t.adminModeration.reportUpdated);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function moderateTarget(report: ContentReport, action: "hide" | "restore") {
    if (!report.target) return;
    setBusy(`target-${report.id}-${action}`);
    setMessage(null);
    setError(null);
    try {
      const payload = { reason: notes[report.id]?.trim() || reasons[report.id]?.trim() || undefined, report_id: report.id };
      if (report.target.type === "post") {
        if (action === "hide") await moderationApi.hidePost(report.target.id, payload);
        else await moderationApi.restorePost(report.target.id, payload);
      } else {
        if (action === "hide") await moderationApi.hideComment(report.target.id, payload);
        else await moderationApi.restoreComment(report.target.id, payload);
      }
      setMessage(action === "hide" ? t.adminModeration.hidden : t.adminModeration.restored);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  function statusTone(status: string) {
    if (status === "open") return "dark" as const;
    if (status === "actioned") return "dark" as const;
    return "neutral" as const;
  }

  function statusLabel(status: string) {
    if (status === "open") return t.adminModeration.statuses.open;
    if (status === "reviewed") return t.adminModeration.statuses.reviewed;
    if (status === "dismissed") return t.adminModeration.statuses.dismissed;
    return t.adminModeration.statuses.actioned;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.adminModeration.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.adminModeration.title}</h2>
        </div>
        {tab === "reports" && (
          <Select aria-label={t.common.status} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-9 w-48 text-[12.5px]">
            <option value="">{t.common.allStatuses}</option>
            <option value="open">{t.adminModeration.statuses.open}</option>
            <option value="reviewed">{t.adminModeration.statuses.reviewed}</option>
            <option value="dismissed">{t.adminModeration.statuses.dismissed}</option>
            <option value="actioned">{t.adminModeration.statuses.actioned}</option>
          </Select>
        )}
      </div>

      <div className="flex gap-2" role="tablist" aria-label={t.adminModeration.title}>
        {(["reports", "actions"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => { setTab(value); setPage(1); }}
            className={cn(
              "rounded-full border px-4 py-2 text-[13px] transition-colors",
              tab === value ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal hover:border-charcoal/40",
            )}
          >
            {value === "reports" ? t.adminModeration.reportsTab : t.adminModeration.actionsTab}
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
      ) : tab === "reports" ? (
        reports.length === 0 && !error ? (
          <EmptyState title={t.adminModeration.emptyReports} />
        ) : (
          <>
            <div className="flex flex-col gap-4">
              {reports.map((report) => (
                <article key={report.id} className="rounded-2xl border border-hairline bg-paper p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(report.status)}>{statusLabel(report.status)}</Badge>
                        <Badge tone="outline">{t.community.feed.reportReason}: {t.community.reasons[report.reason as keyof typeof t.community.reasons] ?? report.reason}</Badge>
                        {report.target && (
                          <Badge tone="outline">
                            {report.target.type === "post" ? t.adminModeration.targetTypes.post : t.adminModeration.targetTypes.comment} #{report.target.id}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 text-[11.5px] text-muted">
                        {t.adminModeration.reporter}: {report.reporter?.name ?? "—"} · {formatDateTime(report.createdAt, locale)}
                      </p>
                    </div>
                    {report.target && (
                      <Link
                        href={report.target.type === "post" ? `/community/${report.target.id}` : `/community/${report.target.postId ?? ""}`}
                        className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline"
                      >
                        {t.common.view}
                      </Link>
                    )}
                  </div>

                  {report.target ? (
                    <div className="mt-3 rounded-xl border border-hairline bg-soft/50 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                        {t.adminModeration.target} · {t.adminModeration.targetUser}: {report.target.author?.name ?? "—"} · {statusLabel(report.target.status)}
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-6 text-charcoal">{report.target.body}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-[12.5px] text-muted">{t.adminModeration.noTarget}</p>
                  )}

                  {report.details && (
                    <p className="mt-2 text-[12.5px] text-charcoal/70">{t.adminModeration.details}: {report.details}</p>
                  )}
                  {report.resolutionNote && (
                    <p className="mt-1 text-[12.5px] text-charcoal/70">{t.adminModeration.resolutionNote}: {report.resolutionNote}</p>
                  )}

                  <div className="mt-4 flex flex-col gap-3 border-t border-hairline pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={notes[report.id] ?? ""}
                        onChange={(event) => setNotes((current) => ({ ...current, [report.id]: event.target.value }))}
                        placeholder={t.adminModeration.resolutionNote}
                        aria-label={t.adminModeration.resolutionNote}
                        className={cn(inputClasses, "h-9 text-[12.5px]")}
                      />
                      <input
                        type="text"
                        value={reasons[report.id] ?? ""}
                        onChange={(event) => setReasons((current) => ({ ...current, [report.id]: event.target.value }))}
                        placeholder={t.adminModeration.reasonPlaceholder}
                        aria-label={t.adminModeration.reasonPlaceholder}
                        className={cn(inputClasses, "h-9 text-[12.5px]")}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {report.target && report.target.status !== "hidden" && (
                        <Button type="button" size="sm" onClick={() => void moderateTarget(report, "hide")} disabled={busy === `target-${report.id}-hide`}>
                          {busy === `target-${report.id}-hide` ? <Spinner /> : null}
                          {t.adminModeration.hide}
                        </Button>
                      )}
                      {report.target && report.target.status === "hidden" && (
                        <Button type="button" size="sm" onClick={() => void moderateTarget(report, "restore")} disabled={busy === `target-${report.id}-restore`}>
                          {busy === `target-${report.id}-restore` ? <Spinner /> : null}
                          {t.adminModeration.restore}
                        </Button>
                      )}
                      {report.status === "open" && (
                        <>
                          <Button type="button" size="sm" variant="secondary" onClick={() => void updateReport(report, "reviewed")} disabled={busy !== null}>
                            {t.adminModeration.markReviewed}
                          </Button>
                          <Button type="button" size="sm" variant="secondary" onClick={() => void updateReport(report, "dismissed")} disabled={busy !== null}>
                            {t.adminModeration.dismiss}
                          </Button>
                        </>
                      )}
                      {report.status !== "actioned" && (
                        <Button type="button" size="sm" variant="secondary" onClick={() => void updateReport(report, "actioned")} disabled={busy !== null}>
                          {t.adminModeration.markActioned}
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {reportMeta && (
              <Pagination
                currentPage={reportMeta.current_page}
                lastPage={reportMeta.last_page}
                labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
                onPage={setPage}
                disabled={loading}
              />
            )}
          </>
        )
      ) : actions.length === 0 && !error ? (
        <EmptyState title={t.adminModeration.emptyActions} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-paper">
            <table className="w-full min-w-[44rem] border-collapse text-start">
              <thead>
                <tr className="border-b border-hairline bg-soft/60">
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.adminModeration.action}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.adminModeration.moderator}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.adminModeration.target}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.adminModeration.reasonPlaceholder.replace(" (optional)", "")}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.adminModeration.time}</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((action) => (
                  <tr key={action.id} className="border-b border-hairline last:border-b-0">
                    <td className="px-4 py-3 text-[12.5px] font-medium text-ink">{action.action}</td>
                    <td className="px-4 py-3 text-[12.5px] text-charcoal">{action.moderator?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-[12.5px] text-charcoal">
                      {action.targetType ? `${action.targetType} #${action.targetId ?? "—"}` : "—"}
                      {action.targetUser ? ` · ${action.targetUser.name}` : ""}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-charcoal/70">{action.reason ?? "—"}</td>
                    <td className="px-4 py-3 text-[12px] text-muted">{formatDateTime(action.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {actionMeta && (
            <Pagination
              currentPage={actionMeta.current_page}
              lastPage={actionMeta.last_page}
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
