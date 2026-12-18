"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { AuditLogItem, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AdminAuditLogsPage() {
  const { t, locale } = useI18n();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [filterInput, setFilterInput] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.auditLogs({ action: actionFilter || undefined, page, per_page: 15 });
      setLogs(result.logs);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, page, t]);

  useEffect(() => {
    // Fetch-on-mount; state updates happen inside the async loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setActionFilter(filterInput.trim());
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.admin.audit.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.admin.audit.title}</h2>
      </div>

      <form onSubmit={applyFilter} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <input
          type="search"
          value={filterInput}
          onChange={(event) => setFilterInput(event.target.value)}
          placeholder={t.admin.audit.filterPlaceholder}
          aria-label={t.admin.audit.filterPlaceholder}
          className={cn(inputClasses, "sm:flex-1")}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm">
            {t.admin.audit.applyFilter}
          </Button>
          {actionFilter && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setFilterInput("");
                setActionFilter("");
                setPage(1);
              }}
            >
              {t.admin.users.reset}
            </Button>
          )}
        </div>
      </form>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div>
            <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
              {t.common.retry}
            </Button>
          </div>
        </div>
      )}

      {loading && logs.length === 0 ? (
        <div className="flex justify-center py-16 text-charcoal" role="status">
          <Spinner />
        </div>
      ) : logs.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-hairline bg-paper px-6 py-14 text-center text-[13.5px] text-muted">
          {t.admin.audit.empty}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-hairline bg-paper">
          <table className="w-full min-w-[52rem] border-collapse text-start">
            <thead>
              <tr className="border-b border-hairline bg-soft/60">
                <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.audit.action}</th>
                <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.audit.actor}</th>
                <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.audit.description}</th>
                <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.audit.time}</th>
                <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.audit.ipAddress}</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-b border-hairline align-top last:border-b-0">
                  <td className="px-4 py-3.5">
                    <span className="ltr-numeric text-[12px] font-medium text-ink" dir="ltr">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-[12.5px] text-charcoal">
                    {log.actor ? (
                      <>
                        <span className="block font-medium text-ink">{log.actor.name}</span>
                        <span className="block text-[11.5px] text-muted">{log.actor.email}</span>
                      </>
                    ) : (
                      t.admin.audit.system
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-[12.5px] text-charcoal/75">{log.description ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-[12px] text-muted">{formatDateTime(log.createdAt, locale)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-[12px] text-muted ltr-numeric" dir="ltr">
                    {log.ipAddress ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button type="button" size="sm" variant="secondary" disabled={meta.current_page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            {t.common.previous}
          </Button>
          <span className="text-[12.5px] text-muted ltr-numeric">
            {t.common.page} {meta.current_page} {t.common.of} {meta.last_page}
          </span>
          <Button type="button" size="sm" variant="secondary" disabled={meta.current_page >= meta.last_page || loading} onClick={() => setPage((value) => value + 1)}>
            {t.common.next}
          </Button>
        </div>
      )}
    </div>
  );
}
