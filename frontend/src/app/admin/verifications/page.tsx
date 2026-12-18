"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { PaginationMeta, User } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AdminVerificationsPage() {
  const { t, locale } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.verifications({ status, page, per_page: 10 });
      setUsers(result.users);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [status, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function decide(target: User, decision: "approved" | "rejected") {
    setBusy(target.id);
    setMessage(null);
    setError(null);
    try {
      await adminApi.updateVerification(target.id, decision, notes[target.id]?.trim() || undefined);
      setMessage(decision === "approved" ? t.adminVerifications.approved : t.adminVerifications.rejected);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.adminVerifications.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.adminVerifications.title}</h2>
        </div>
        <Select
          aria-label={t.adminVerifications.statusFilter}
          value={status}
          onChange={(event) => { setStatus(event.target.value); setPage(1); }}
          className="h-9 w-48 text-[12.5px]"
        >
          <option value="pending">{t.profile.statusPending}</option>
          <option value="verified">{t.profile.statusVerified}</option>
          <option value="rejected">{t.profile.statusRejected}</option>
          <option value="unverified">{t.profile.statusUnverified}</option>
        </Select>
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
      ) : users.length === 0 && !error ? (
        <EmptyState title={t.adminVerifications.empty} />
      ) : (
        <div className="flex flex-col gap-4">
          {users.map((target) => (
            <article key={target.id} className="rounded-2xl border border-hairline bg-paper p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[15px] font-medium text-ink">{target.profile?.fullName ?? target.name}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted">{target.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone="outline">{t.auth.accountTypes[target.accountType].title}</Badge>
                    <Badge tone={target.profile?.verificationStatus === "verified" ? "dark" : "neutral"}>
                      {target.profile?.verificationStatus === "pending" ? t.profile.statusPending
                        : target.profile?.verificationStatus === "rejected" ? t.profile.statusRejected
                          : target.profile?.verificationStatus === "verified" ? t.profile.statusVerified
                            : t.profile.statusUnverified}
                    </Badge>
                    {target.profile?.reviewedAt && <span className="text-[11.5px] text-muted">{formatDateTime(target.profile.reviewedAt, locale)}</span>}
                  </div>
                </div>
              </div>
              <dl className="mt-4 grid gap-3 text-[12.5px] sm:grid-cols-2">
                <div><dt className="text-muted">{t.auth.common.university}</dt><dd className="mt-0.5 font-medium text-charcoal">{target.profile?.university ?? "—"}</dd></div>
                <div><dt className="text-muted">{t.auth.common.specialisation}</dt><dd className="mt-0.5 font-medium text-charcoal">{target.profile?.specialisation ?? "—"}</dd></div>
                <div><dt className="text-muted">{t.auth.common.qualifications}</dt><dd className="mt-0.5 whitespace-pre-wrap font-medium text-charcoal">{target.profile?.qualifications ?? "—"}</dd></div>
                <div><dt className="text-muted">{t.auth.common.country} / {t.auth.common.city}</dt><dd className="mt-0.5 font-medium text-charcoal">{[target.profile?.country, target.profile?.city].filter(Boolean).join(", ") || "—"}</dd></div>
              </dl>
              {status === "pending" && (
                <div className="mt-4 flex flex-col gap-2 border-t border-hairline pt-4 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={notes[target.id] ?? ""}
                    onChange={(event) => setNotes((current) => ({ ...current, [target.id]: event.target.value }))}
                    placeholder={t.adminVerifications.notePlaceholder}
                    aria-label={t.adminVerifications.notePlaceholder}
                    className={cn(inputClasses, "h-9 text-[12.5px] sm:flex-1")}
                  />
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={() => void decide(target, "approved")} disabled={busy === target.id}>
                      {busy === target.id ? <Spinner /> : null}
                      {t.adminVerifications.approve}
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void decide(target, "rejected")} disabled={busy === target.id}>
                      {t.adminVerifications.reject}
                    </Button>
                  </div>
                </div>
              )}
            </article>
          ))}
          {meta && (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
              onPage={setPage}
              disabled={loading}
            />
          )}
        </div>
      )}
    </div>
  );
}
