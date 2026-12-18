"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { caseAdminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { formatDateTime } from "@/lib/format";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import type { CaseAdminStats } from "@/lib/types";

function BarRow({ label, value, max }: { label: string; value: number; max: number }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <li className="flex items-center gap-3 text-[12px]">
      <span className="w-28 shrink-0 truncate text-charcoal/75">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
        <div className="h-full rounded-full bg-ink transition-all" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-8 shrink-0 text-end text-ink ltr-numeric">{value}</span>
    </li>
  );
}

export default function AdminAnalyticsPage() {
  const { t, locale } = useI18n();
  const [stats, setStats] = useState<CaseAdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await caseAdminApi.stats());
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error || !stats) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button>
      </div>
    );
  }

  const maxSpecialty = Math.max(1, ...stats.bySpecialty.map((item) => item.publishedCases));
  const maxPublication = Math.max(1, ...stats.publicationActivity.map((item) => item.count));
  const maxSubmission = Math.max(1, ...stats.submissionTrends.map((item) => item.count));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.analytics}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.analyticsSubtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label={t.cases.admin.totals.total} value={stats.totals.total} />
        <StatTile label={t.cases.admin.totals.published} value={stats.totals.published} />
        <StatTile label={t.cases.admin.totals.pending} value={stats.totals.pendingSubmissions} />
        <StatTile label={t.cases.admin.totals.underReview} value={stats.totals.underReview} />
        <StatTile label={t.cases.admin.totals.approved} value={stats.totals.approved} />
        <StatTile label={t.cases.admin.totals.rejected} value={stats.totals.rejected} />
        <StatTile label={t.cases.admin.totals.views} value={stats.totals.totalViews} />
        <StatTile label={t.cases.admin.totals.comments} value={stats.totals.comments} />
        <StatTile label={t.cases.admin.totals.bookmarks} value={stats.totals.bookmarks} />
        <StatTile label={t.cases.admin.totals.reports} value={stats.moderation.openReports} />
        <StatTile label={t.cases.admin.turnaround} value={stats.averageReviewTurnaroundHours !== null ? `${stats.averageReviewTurnaroundHours} h` : "—"} />
        <StatTile label={t.cases.admin.submissionToPublish} value={stats.averageSubmissionToPublishHours !== null ? `${stats.averageSubmissionToPublishHours} h` : "—"} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.bySpecialty}</h3>
          {stats.bySpecialty.every((item) => item.publishedCases === 0) ? (
            <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.admin.noData}</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {stats.bySpecialty.filter((item) => item.publishedCases > 0).map((item) => (
                <BarRow key={item.slug} label={item.labels[locale] || item.name} value={item.publishedCases} max={maxSpecialty} />
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.mostViewed}</h3>
          {stats.mostViewed.length === 0 ? (
            <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.admin.noData}</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {stats.mostViewed.map((item) => (
                <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 text-[12.5px]">
                  <Link href={`/cases/${item.id}`} className="min-w-0 truncate font-medium text-ink underline-offset-4 hover:underline" dir="auto">
                    {item.titles[locale] || item.title}
                  </Link>
                  <span className="min-w-0 shrink-0 text-end text-muted ltr-numeric">{item.viewsCount} {t.cases.library.views} · {item.commentsCount} {t.cases.admin.totals.comments}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.publicationActivity}</h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            {stats.publicationActivity.map((item) => (
              <BarRow key={item.month} label={item.month} value={item.count} max={maxPublication} />
            ))}
          </ul>
        </Card>

        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.submissionTrends}</h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            {stats.submissionTrends.map((item) => (
              <BarRow key={item.month} label={item.month} value={item.count} max={maxSubmission} />
            ))}
          </ul>
        </Card>

        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.topContributors}</h3>
          {stats.topContributors.length === 0 ? (
            <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.admin.noData}</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {stats.topContributors.map((item) => (
                <li key={item.userId} className="flex items-center justify-between gap-3 text-[12.5px]">
                  <span className="truncate text-ink">{item.name}</span>
                  <span className="shrink-0 text-muted ltr-numeric">{item.totalCases} · {item.publishedCases} {t.cases.authoring.published}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.recentModeration}</h3>
          {stats.moderation.recentActions.length === 0 ? (
            <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.moderation.emptyActions}</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {stats.moderation.recentActions.map((action) => (
                <li key={action.id} className="text-[12px]">
                  <p className="text-ink">{action.action.replace(/_/g, " ")}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{action.moderator?.name ?? "—"} · {formatDateTime(action.createdAt, locale)}{action.reason ? ` · ${action.reason}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
