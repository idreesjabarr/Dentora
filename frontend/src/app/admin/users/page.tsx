"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { PaginationMeta, RoleWithPermissions, User, VerificationStatus } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { inputClasses } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AdminUsersPage() {
  const { t } = useI18n();
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [accountType, setAccountType] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<Record<number, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<number, string>>({});
  const [statusTarget, setStatusTarget] = useState<User | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const canManageRoles = Boolean(currentUser?.permissions.includes("users.manage_roles"));
  const canVerify = Boolean(currentUser?.permissions.includes("users.verify_professional"));
  const canManageStatus = Boolean(currentUser?.permissions.includes("users.manage_status"));
  const isSuperAdmin = Boolean(currentUser?.roles.some((role) => role.slug === "super_admin"));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.users({
        q: appliedQ || undefined,
        account_type: accountType || undefined,
        verification_status: verificationStatus || undefined,
        page,
        per_page: 10,
      });
      setUsers(result.users);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [appliedQ, accountType, verificationStatus, page, t]);

  useEffect(() => {
    // Fetch-on-mount; state updates happen inside the async loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    adminApi
      .roles()
      .then(setRoles)
      .catch(() => undefined);
  }, []);

  const assignableRoles = useMemo(
    () => roles.filter((role) => isSuperAdmin || !["super_admin", "admin"].includes(role.slug)),
    [roles, isSuperAdmin],
  );

  function replaceUser(updated: User) {
    setUsers((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
  }

  function resetFilters() {
    setQ("");
    setAppliedQ("");
    setAccountType("");
    setVerificationStatus("");
    setPage(1);
  }

  async function saveRole(target: User) {
    const role = roleDraft[target.id] ?? target.roles[0]?.slug;
    if (!role) return;
    setBusy(target.id);
    setMessage(null);
    setActionError(null);
    try {
      const updated = await adminApi.updateRole(target.id, role);
      replaceUser(updated);
      setRoleDraft((draft) => {
        const next = { ...draft };
        delete next[target.id];
        return next;
      });
      setMessage(t.admin.users.updateRoleSuccess);
    } catch (err) {
      setActionError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function decideVerification(target: User, decision: "approved" | "rejected") {
    setBusy(target.id);
    setMessage(null);
    setActionError(null);
    try {
      const updated = await adminApi.updateVerification(target.id, decision, noteDraft[target.id]);
      replaceUser(updated);
      setNoteDraft((draft) => {
        const next = { ...draft };
        delete next[target.id];
        return next;
      });
      setMessage(t.admin.users.updateVerificationSuccess);
    } catch (err) {
      setActionError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function applyStatusChange() {
    if (!statusTarget) return;
    setStatusBusy(true);
    setMessage(null);
    setActionError(null);
    try {
      const nextStatus = statusTarget.status === "active" ? "suspended" : "active";
      const updated = await adminApi.updateStatus(statusTarget.id, nextStatus);
      replaceUser(updated);
      setMessage(t.admin.users.statusUpdated);
      setStatusTarget(null);
    } catch (err) {
      setActionError(describeApiError(err, t));
      setStatusTarget(null);
    } finally {
      setStatusBusy(false);
    }
  }

  function canToggleStatus(target: User): boolean {
    if (!canManageStatus || target.id === currentUser?.id) return false;
    if (target.roles.some((role) => role.slug === "admin" || role.slug === "super_admin") && !isSuperAdmin) return false;
    return true;
  }

  function renderStatusControl(target: User) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Badge tone={target.status === "active" ? "neutral" : "dark"}>
          {target.status === "active" ? t.admin.users.statusActive : t.admin.users.statusSuspended}
        </Badge>
        {canToggleStatus(target) && (
          <Button type="button" size="sm" variant="secondary" onClick={() => setStatusTarget(target)}>
            {target.status === "active" ? t.admin.users.suspend : t.admin.users.activate}
          </Button>
        )}
      </div>
    );
  }

  const verificationTone = (status: VerificationStatus) => (status === "verified" ? "dark" : status === "pending" ? "outline" : "neutral");

  function verificationLabel(status: VerificationStatus): string {
    switch (status) {
      case "verified":
        return t.profile.statusVerified;
      case "pending":
        return t.profile.statusPending;
      case "rejected":
        return t.profile.statusRejected;
      case "not_applicable":
        return t.profile.statusNotApplicable;
      default:
        return t.profile.statusUnverified;
    }
  }

  function renderRoleControl(target: User) {
    const currentRole = target.roles[0]?.slug ?? "";
    const targetIsSuper = target.roles.some((role) => role.slug === "super_admin");
    const locked = !canManageRoles || (targetIsSuper && !isSuperAdmin);

    if (!canManageRoles) {
      return <span className="text-[13px] text-charcoal">{target.roles[0]?.name ?? "—"}</span>;
    }

    return (
      <div className="flex items-center gap-2">
        <Select
          aria-label={t.admin.users.roleLabel}
          value={roleDraft[target.id] ?? currentRole}
          onChange={(event) => setRoleDraft((draft) => ({ ...draft, [target.id]: event.target.value }))}
          disabled={locked || busy === target.id}
          className="h-9 min-w-[8.5rem] text-[12.5px]"
        >
          {assignableRoles.map((role) => (
            <option key={role.slug} value={role.slug}>
              {role.name}
            </option>
          ))}
          {!assignableRoles.some((role) => role.slug === currentRole) && (
            <option value={currentRole}>{target.roles[0]?.name ?? currentRole}</option>
          )}
        </Select>
        <Button type="button" size="sm" variant="secondary" disabled={locked || busy === target.id || (roleDraft[target.id] ?? currentRole) === currentRole} onClick={() => void saveRole(target)}>
          {busy === target.id ? <Spinner /> : null}
          {t.admin.users.saveRole}
        </Button>
      </div>
    );
  }

  function renderVerificationControl(target: User) {
    const status = target.profile?.verificationStatus ?? "unverified";
    return (
      <div className="flex flex-col gap-2">
        <Badge tone={verificationTone(status)} className="w-fit">
          {verificationLabel(status)}
        </Badge>
        {canVerify && target.accountType !== "student" && status !== "verified" && !target.roles.some((role) => role.isAdministrative) && (
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={noteDraft[target.id] ?? ""}
              onChange={(event) => setNoteDraft((draft) => ({ ...draft, [target.id]: event.target.value }))}
              placeholder={t.admin.users.rejectReason}
              aria-label={t.admin.users.rejectReason}
              className={cn(inputClasses, "h-9 text-[12.5px]")}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={busy === target.id} onClick={() => void decideVerification(target, "approved")}>
                {t.admin.users.approve}
              </Button>
              <Button type="button" size="sm" variant="secondary" disabled={busy === target.id} onClick={() => void decideVerification(target, "rejected")}>
                {t.admin.users.reject}
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.admin.users.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.admin.users.title}</h2>
      </div>

      <form onSubmit={submitSearch} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t.admin.users.searchPlaceholder}
            aria-label={t.admin.users.searchPlaceholder}
            className={cn(inputClasses, "md:col-span-2")}
          />
          <Select
            aria-label={t.admin.users.accountTypeFilter}
            value={accountType}
            onChange={(event) => {
              setAccountType(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t.admin.users.allAccountTypes}</option>
            <option value="student">{t.auth.accountTypes.student.title}</option>
            <option value="dentist">{t.auth.accountTypes.dentist.title}</option>
            <option value="specialist">{t.auth.accountTypes.specialist.title}</option>
            <option value="instructor">{t.auth.accountTypes.instructor.title}</option>
          </Select>
          <Select
            aria-label={t.admin.users.verificationFilter}
            value={verificationStatus}
            onChange={(event) => {
              setVerificationStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t.admin.users.allVerifications}</option>
            <option value="unverified">{t.profile.statusUnverified}</option>
            <option value="pending">{t.profile.statusPending}</option>
            <option value="verified">{t.profile.statusVerified}</option>
            <option value="rejected">{t.profile.statusRejected}</option>
            <option value="not_applicable">{t.profile.statusNotApplicable}</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm">
            {t.admin.users.search}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
            {t.admin.users.reset}
          </Button>
          {meta && (
            <span className="ms-auto text-[12px] text-muted ltr-numeric">
              {meta.total} {t.admin.users.total}
            </span>
          )}
        </div>
      </form>

      {message && <Alert tone="success">{message}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}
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

      {loading && users.length === 0 ? (
        <div className="flex justify-center py-16 text-charcoal" role="status">
          <Spinner />
        </div>
      ) : users.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-hairline bg-paper px-6 py-14 text-center text-[13.5px] text-muted">
          {t.admin.users.noResults}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-hairline bg-paper md:block">
            <table className="w-full min-w-[64rem] border-collapse text-start">
              <thead>
                <tr className="border-b border-hairline bg-soft/60">
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.users.name}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.users.accountType}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.users.role}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.users.verification}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.admin.users.status}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((target) => (
                  <tr key={target.id} className="border-b border-hairline align-top last:border-b-0">
                    <td className="px-4 py-4">
                      <p className="text-[13.5px] font-medium text-ink">{target.name}</p>
                      <p className="mt-0.5 text-[12px] text-muted">{target.email}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {target.emailVerified ? t.admin.users.emailVerified : t.admin.users.emailUnverified}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-[13px] text-charcoal">
                      <Badge tone="outline">{t.auth.accountTypes[target.accountType].title}</Badge>
                    </td>
                    <td className="px-4 py-4">{renderRoleControl(target)}</td>
                    <td className="px-4 py-4">{renderVerificationControl(target)}</td>
                    <td className="px-4 py-4">{renderStatusControl(target)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {users.map((target) => (
              <article key={target.id} className="rounded-2xl border border-hairline bg-paper p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-ink">{target.name}</p>
                    <p className="truncate text-[12px] text-muted">{target.email}</p>
                  </div>
                  <Badge tone={target.status === "active" ? "neutral" : "dark"}>
                    {target.status === "active" ? t.admin.users.statusActive : t.admin.users.statusSuspended}
                  </Badge>
                </div>
                {canToggleStatus(target) && (
                  <div className="mt-3">
                    <Button type="button" size="sm" variant="secondary" onClick={() => setStatusTarget(target)}>
                      {target.status === "active" ? t.admin.users.suspend : t.admin.users.activate}
                    </Button>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{t.auth.accountTypes[target.accountType].title}</Badge>
                  <span className="text-[11.5px] text-muted">
                    {target.emailVerified ? t.admin.users.emailVerified : t.admin.users.emailUnverified}
                  </span>
                </div>
                <div className="mt-4 border-t border-hairline pt-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{t.admin.users.role}</p>
                  {renderRoleControl(target)}
                </div>
                <div className="mt-4 border-t border-hairline pt-3">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{t.admin.users.verification}</p>
                  {renderVerificationControl(target)}
                </div>
              </article>
            ))}
          </div>
        </>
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

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.status === "active" ? t.admin.users.suspendConfirmTitle : t.admin.users.confirmActivateTitle}
        body={statusTarget?.status === "active" ? t.admin.users.suspendConfirmBody : t.admin.users.confirmActivateBody}
        confirmLabel={statusTarget?.status === "active" ? t.admin.users.suspend : t.admin.users.activate}
        cancelLabel={t.common.cancel}
        busy={statusBusy}
        onConfirm={() => void applyStatusChange()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
