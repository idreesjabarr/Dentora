"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { adminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import type { AdminOverview } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";

export default function AdminOverviewPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await adminApi.overview());
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // Fetch-on-mount; state updates happen inside the async loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-charcoal" role="status">
        <Spinner />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="error">{error ?? t.admin.common.loadError}</Alert>
        <div>
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            {t.common.retry}
          </Button>
        </div>
      </div>
    );
  }

  const can = (permission: string) => Boolean(user?.permissions.includes(permission));

  const types = [
    { label: t.admin.overview.student, value: data.account_types.student },
    { label: t.admin.overview.dentist, value: data.account_types.dentist },
    { label: t.admin.overview.specialist, value: data.account_types.specialist },
    { label: t.admin.overview.instructor, value: data.account_types.instructor },
  ];
  const maxType = Math.max(1, ...types.map((item) => item.value));
  const maxRole = Math.max(1, ...data.roles.map((role) => role.users));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.admin.overview.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.admin.overview.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("users.view") && <Button href="/admin/users" variant="secondary" size="sm">{t.admin.overview.manageUsers}</Button>}
          {can("users.verify_professional") && <Button href="/admin/verifications" variant="secondary" size="sm">{t.admin.overview.viewVerifications}</Button>}
          {can("community.moderate") && <Button href="/admin/moderation" variant="secondary" size="sm">{t.admin.overview.openModeration}</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatTile label={t.admin.overview.totalUsers} value={data.users.total} />
        <StatTile label={t.admin.overview.activeUsers} value={data.users.active} />
        <StatTile label={t.admin.overview.pendingVerification} value={data.verification.pending} />
        <StatTile label={t.admin.overview.verifiedEmails} value={data.users.verified_email} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <p className="eyebrow">{t.admin.overview.accountBreakdown}</p>
          <ul className="mt-4 flex flex-col gap-3">
            {types.map((item) => (
              <li key={item.label}>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-charcoal">{item.label}</span>
                  <span className="font-medium text-ink ltr-numeric">{item.value}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-mist">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round((item.value / maxType) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <p className="eyebrow">{t.admin.overview.rolesTitle}</p>
          <ul className="mt-4 flex flex-col gap-3">
            {data.roles.map((role) => (
              <li key={role.slug}>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-charcoal">{role.name}</span>
                  <span className="font-medium text-ink ltr-numeric">{role.users} {t.admin.overview.usersLabel}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-mist">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round((role.users / maxRole) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{t.admin.overview.academyTitle}</p>
            {can("academy.courses.manage_all") && <Link href="/academy/manage" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.manageCourses}</Link>}
          </div>
          <dl className="mt-4 flex flex-col gap-2.5 text-[12.5px]">
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.publishedCourses}</dt><dd className="font-medium text-ink ltr-numeric">{data.academy.courses_published}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.draftCourses}</dt><dd className="font-medium text-ink ltr-numeric">{data.academy.courses_draft}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.lessons}</dt><dd className="font-medium text-ink ltr-numeric">{data.academy.lessons}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.enrollments}</dt><dd className="font-medium text-ink ltr-numeric">{data.academy.enrollments}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.completedEnrollments}</dt><dd className="font-medium text-ink ltr-numeric">{data.academy.completed_enrollments}</dd></div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{t.admin.overview.quizTitle}</p>
            {can("quizzes.manage_all") && <Link href="/quizzes/manage" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.manageQuizzes}</Link>}
          </div>
          <dl className="mt-4 flex flex-col gap-2.5 text-[12.5px]">
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.quizzesPublished}</dt><dd className="font-medium text-ink ltr-numeric">{data.quizzes.published}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.attempts}</dt><dd className="font-medium text-ink ltr-numeric">{data.quizzes.submitted_attempts}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.avgScore}</dt><dd className="font-medium text-ink ltr-numeric">{data.quizzes.average_percentage}%</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.passRate}</dt><dd className="font-medium text-ink ltr-numeric">{data.quizzes.pass_rate}%</dd></div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{t.admin.overview.moderationTitle}</p>
            {can("community.moderate") && <Link href="/admin/moderation" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.openModeration}</Link>}
          </div>
          <dl className="mt-4 flex flex-col gap-2.5 text-[12.5px]">
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.openReports}</dt><dd className="font-medium text-ink ltr-numeric">{data.moderation.open_reports}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.posts}</dt><dd className="font-medium text-ink ltr-numeric">{data.moderation.posts}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.comments}</dt><dd className="font-medium text-ink ltr-numeric">{data.moderation.comments}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.hiddenPosts}</dt><dd className="font-medium text-ink ltr-numeric">{data.moderation.hidden_posts}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t.admin.overview.actionsToday}</dt><dd className="font-medium text-ink ltr-numeric">{data.moderation.actions_today}</dd></div>
          </dl>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">{t.admin.overview.recentActivity}</p>
          {can("audit_logs.view") && <Link href="/admin/audit-logs" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.viewAudit}</Link>}
        </div>
        {data.recent_audit.length === 0 ? (
          <p className="mt-4 text-[13px] text-charcoal/65">{t.admin.overview.noActivity}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {data.recent_audit.map((log) => (
              <li key={log.id} className="flex flex-col justify-between gap-1 rounded-lg border border-hairline bg-soft/40 px-3 py-2 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-ink">{log.action}</p>
                  <p className="text-[11.5px] text-charcoal/65">{log.description}</p>
                </div>
                <p className="shrink-0 text-[11px] text-muted">{log.actor?.name ?? t.admin.audit.system} · {formatDateTime(log.createdAt, locale)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data.clinical && (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{t.cases.admin.title}</p>
            <div className="flex gap-3">
              <Link href="/admin/cases" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.admin.cases}</Link>
              <Link href="/admin/cases/analytics" className="text-[12px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.admin.analytics}</Link>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile label={t.cases.panels.totalPublished} value={data.clinical.totals.published} />
            <StatTile label={t.cases.panels.pendingSubmissions} value={data.clinical.totals.pendingSubmissions} />
            <StatTile label={t.cases.panels.underReview} value={data.clinical.totals.underReview} />
            <StatTile label={t.cases.panels.rejectedCases} value={data.clinical.totals.rejected} />
          </div>
          {data.clinical.bySpecialty.filter((item) => item.publishedCases > 0).length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {data.clinical.bySpecialty.filter((item) => item.publishedCases > 0).slice(0, 6).map((item) => (
                <li key={item.slug} className="flex items-center justify-between gap-3 text-[12.5px]">
                  <span className="truncate text-charcoal/75">{item.labels[locale] || item.name}</span>
                  <span className="font-medium text-ink ltr-numeric">{item.publishedCases}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {can("users.view") && <Button href="/admin/users" variant="secondary" size="sm">{t.admin.overview.manageUsers}</Button>}
        {can("roles.view") && <Button href="/admin/roles" variant="secondary" size="sm">{t.admin.overview.viewRoles}</Button>}
        {can("audit_logs.view") && <Button href="/admin/audit-logs" variant="secondary" size="sm">{t.admin.overview.viewAudit}</Button>}
      </div>
    </div>
  );
}
