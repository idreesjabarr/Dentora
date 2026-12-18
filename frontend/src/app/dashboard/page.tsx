"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authApi, dashboardApi, profileApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { DashboardData } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { ProgressBar } from "@/components/ui/ProgressBar";

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { user, setUser } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"resend" | "verify" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardApi.get();
      setData(result);
      if (result.user) setUser(result.user);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t, setUser]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!user) return null;

  async function resendEmail() {
    setBusy("resend");
    setMessage(null);
    setActionError(null);
    try {
      await authApi.resendVerification();
      setMessage(t.dashboard.emailSent);
    } catch (err) {
      setActionError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function requestVerification() {
    setBusy("verify");
    setMessage(null);
    setActionError(null);
    try {
      const updated = await profileApi.requestVerification();
      setUser(updated);
      setMessage(t.profile.requested);
      await load();
    } catch (err) {
      setActionError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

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
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div><Button type="button" variant="secondary" size="sm" onClick={() => void load()}>{t.common.retry}</Button></div>
      </div>
    );
  }

  const profile = data.user.profile;
  const completion = data.user.profileCompletion ?? user.profileCompletion;
  const status = profile?.verificationStatus ?? "unverified";
  const isProfessional = user.accountType !== "student";
  const statusText =
    status === "verified" ? t.profile.statusVerified
      : status === "pending" ? t.profile.statusPending
        : status === "rejected" ? t.profile.statusRejected
          : status === "not_applicable" ? t.profile.statusNotApplicable
            : t.profile.statusUnverified;

  const panels = data.panels;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.dashboard.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">
            {t.dashboard.welcome}, {data.user.name.split(" ")[0]}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="outline">{t.auth.accountTypes[data.user.accountType].title}</Badge>
          <Badge>{data.user.roles[0]?.name ?? "—"}</Badge>
          <Badge tone={data.user.emailVerified ? "dark" : "neutral"}>
            {data.user.emailVerified ? t.profile.emailVerified : t.profile.emailNotVerified}
          </Badge>
        </div>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}

      {!data.user.emailVerified && (
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-charcoal/15 bg-paper p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <h3 className="text-[15px] font-medium text-ink">{t.dashboard.verifyEmailTitle}</h3>
            <p className="mt-1 max-w-xl text-[13px] leading-6 text-charcoal/70">{t.dashboard.verifyEmailBody}</p>
          </div>
          <Button type="button" variant="secondary" onClick={() => void resendEmail()} disabled={busy === "resend"} className="shrink-0">
            {busy === "resend" ? <Spinner /> : null}
            {t.dashboard.resendEmail}
          </Button>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <p className="eyebrow">{t.dashboard.profileCompletion}</p>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-medium tracking-tight text-ink ltr-numeric">{completion.percent}%</span>
            <span className="text-[12px] text-muted">{t.dashboard.completionOf}</span>
          </div>
          <ProgressBar value={completion.percent} label={t.dashboard.profileCompletion} className="mt-4" />
          <p className="mt-3 text-[12.5px] text-charcoal/65 ltr-numeric">{completion.completed} / {completion.total}</p>
          <Link href="/dashboard/profile" className="mt-4 inline-flex text-[13px] font-medium text-ink underline-offset-4 hover:underline">
            {completion.percent < 100 ? t.dashboard.completeProfile : t.dashboard.updateProfile}
          </Link>
        </Card>

        <Card>
          <p className="eyebrow">{t.dashboard.verificationTitle}</p>
          {isProfessional ? (
            <>
              <div className="mt-3 flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${status === "verified" ? "bg-ink" : status === "pending" ? "bg-muted" : "bg-line"}`} aria-hidden="true" />
                <p className="text-[17px] font-medium text-ink">{statusText}</p>
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-charcoal/65">
                {status === "pending" ? t.dashboard.verificationPendingBody
                  : status === "verified" ? t.dashboard.verificationVerifiedBody
                    : status === "rejected" ? t.dashboard.verificationRejectedBody
                      : t.dashboard.verificationBody}
              </p>
              {profile?.verificationNote && (
                <p className="mt-2 rounded-lg bg-soft px-3 py-2 text-[12px] text-charcoal">
                  {t.profile.reviewedNote}: {profile.verificationNote}
                </p>
              )}
              {(status === "unverified" || status === "rejected") && (
                <Button type="button" size="sm" variant="secondary" className="mt-4" onClick={() => void requestVerification()} disabled={busy === "verify"}>
                  {busy === "verify" ? <Spinner /> : null}
                  {t.dashboard.requestVerification}
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 text-[17px] font-medium text-ink">{t.profile.statusNotApplicable}</p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-charcoal/65">{t.dashboard.verificationBody}</p>
            </>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">{t.notifications.title}</p>
            <Badge tone={data.notifications.unread > 0 ? "dark" : "neutral"} className="ltr-numeric">
              {data.notifications.unread} {t.notifications.unreadCount}
            </Badge>
          </div>
          {data.notifications.recent.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-charcoal/65">{t.dashboard.noNotifications}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {data.notifications.recent.slice(0, 3).map((item) => (
                <li key={item.id} className="rounded-lg border border-hairline bg-soft/50 px-3 py-2">
                  <p className={`text-[12.5px] ${item.read ? "text-charcoal/65" : "font-medium text-ink"}`}>{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(item.createdAt, locale)}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/notifications" className="mt-4 inline-flex text-[13px] font-medium text-ink underline-offset-4 hover:underline">
            {t.dashboard.viewAll}
          </Link>
        </Card>
      </div>

      {panels.student && (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.dashboard.enrolledCourses}</p>
                <Link href="/academy/my" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.viewAll}</Link>
              </div>
              {panels.student.enrolledCourses.length === 0 ? (
                <div className="mt-4 flex flex-col gap-3">
                  <p className="text-[13px] text-charcoal/65">{t.dashboard.noEnrolled}</p>
                  <div><Button href="/academy/courses" size="sm" variant="secondary">{t.dashboard.exploreAcademy}</Button></div>
                </div>
              ) : (
                <ul className="mt-4 flex flex-col gap-4">
                  {panels.student.enrolledCourses.map((item) => (
                    <li key={item.enrollmentId}>
                      <div className="flex items-center justify-between gap-3">
                        <Link href={`/academy/learn/${item.course.slug}`} className="truncate text-[13.5px] font-medium text-ink underline-offset-4 hover:underline">
                          {item.course.title}
                        </Link>
                        <span className="shrink-0 text-[12px] text-muted ltr-numeric">{item.progress.percent}%</span>
                      </div>
                      <ProgressBar value={item.progress.percent} label={item.course.title} className="mt-2" />
                      <p className="mt-1.5 text-[11.5px] text-muted ltr-numeric">{item.progress.completedLessons} / {item.progress.totalLessons} {t.academy.card.lessons}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.dashboard.recentQuizResults}</p>
                <Link href="/quizzes/history" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.viewAll}</Link>
              </div>
              {panels.student.recentQuizResults.length === 0 ? (
                <div className="mt-4 flex flex-col gap-3">
                  <p className="text-[13px] text-charcoal/65">{t.dashboard.noQuizResults}</p>
                  <div><Button href="/quizzes" size="sm" variant="secondary">{t.quiz.title}</Button></div>
                </div>
              ) : (
                <ul className="mt-4 flex flex-col gap-2.5">
                  {panels.student.recentQuizResults.map((attempt) => (
                    <li key={attempt.id}>
                      <Link href={`/quizzes/attempts/${attempt.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-soft/40 px-3 py-2.5 hover:border-charcoal/25">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-ink">{attempt.quiz.title}</p>
                          <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(attempt.submittedAt, locale)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-[13px] font-medium text-ink ltr-numeric">{attempt.percentage}%</span>
                          <Badge tone={attempt.passed ? "dark" : "outline"}>{attempt.passed ? t.quiz.attempt.passed : t.quiz.attempt.failed}</Badge>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <CommunityActivityPanel activity={panels.student.communityActivity} />
        </>
      )}

      {panels.professional && (
        <>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.dashboard.availableContent}</p>
              <Link href="/academy/courses" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.viewAll}</Link>
            </div>
            {panels.professional.availableCourses.length === 0 ? (
              <p className="mt-3 text-[13px] text-charcoal/65">{t.academy.catalog.emptyBody}</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {panels.professional.availableCourses.map((course) => (
                  <Link key={course.id} href={`/academy/courses/${course.slug}`} className="rounded-xl border border-hairline bg-soft/40 p-4 transition-colors hover:border-charcoal/25">
                    {course.category && <Badge tone="outline">{course.category.name}</Badge>}
                    <p className="mt-2 text-[13.5px] font-medium leading-snug text-ink">{course.title}</p>
                    <p className="mt-2 text-[11.5px] text-muted ltr-numeric">{course.lessonsCount ?? 0} {t.academy.card.lessons}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.dashboard.quizHistory}</p>
              <Link href="/quizzes/history" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.viewAll}</Link>
            </div>
            {panels.professional.quizHistory.length === 0 ? (
              <p className="mt-3 text-[13px] text-charcoal/65">{t.dashboard.noQuizResults}</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2.5">
                {panels.professional.quizHistory.map((attempt) => (
                  <li key={attempt.id}>
                    <Link href={`/quizzes/attempts/${attempt.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-soft/40 px-3 py-2.5 hover:border-charcoal/25">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink">{attempt.quiz.title}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(attempt.submittedAt, locale)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[13px] font-medium text-ink ltr-numeric">{attempt.percentage}%</span>
                        <Badge tone={attempt.passed ? "dark" : "outline"}>{attempt.passed ? t.quiz.attempt.passed : t.quiz.attempt.failed}</Badge>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <CommunityActivityPanel activity={panels.professional.communityActivity} />
        </>
      )}

      {panels.instructor && (
        <section className="flex flex-col gap-5">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.dashboard.teachingStats}</p>
              <Link href="/academy/manage" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.manageCourses}</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatTile label={t.dashboard.statCourses} value={panels.instructor.stats.courses} />
              <StatTile label={t.dashboard.statPublished} value={panels.instructor.stats.publishedCourses} />
              <StatTile label={t.dashboard.statStudents} value={panels.instructor.stats.students} />
              <StatTile label={t.dashboard.statQuizzes} value={panels.instructor.stats.quizzes} />
              <StatTile label={t.dashboard.statLessons} value={panels.instructor.stats.lessons} />
              <StatTile label={t.academy.manage.enrollments} value={panels.instructor.stats.enrollments} />
              <StatTile label={t.dashboard.complete} value={panels.instructor.stats.completedEnrollments} />
              <StatTile label={t.dashboard.statPublished} value={panels.instructor.stats.publishedQuizzes} />
            </div>
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.dashboard.yourCourses}</p>
                <Link href="/academy/manage" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.academy.manage.title}</Link>
              </div>
              {panels.instructor.courses.length === 0 ? (
                <p className="mt-3 text-[13px] text-charcoal/65">{t.dashboard.noCourses}</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-2.5">
                  {panels.instructor.courses.map((course) => (
                    <li key={course.id}>
                      <Link href={`/academy/manage/${course.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-soft/40 px-3 py-2.5 hover:border-charcoal/25">
                        <span className="truncate text-[13px] font-medium text-ink">{course.title}</span>
                        <Badge tone={course.status === "published" ? "dark" : "outline"}>
                          {course.status === "published" ? t.academy.card.published : t.academy.card.draft}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.dashboard.yourQuizzes}</p>
                <Link href="/quizzes/manage" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.quiz.manage.title}</Link>
              </div>
              {panels.instructor.quizzes.length === 0 ? (
                <p className="mt-3 text-[13px] text-charcoal/65">{t.dashboard.noQuizzes}</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-2.5">
                  {panels.instructor.quizzes.map((quiz) => (
                    <li key={quiz.id}>
                      <Link href={`/quizzes/manage/${quiz.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-soft/40 px-3 py-2.5 hover:border-charcoal/25">
                        <span className="truncate text-[13px] font-medium text-ink">{quiz.title}</span>
                        <Badge tone={quiz.status === "published" ? "dark" : "outline"}>
                          {quiz.status === "published" ? t.academy.card.published : t.academy.card.draft}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </section>
      )}

      {panels.admin && (
        <section className="flex flex-col gap-5">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.dashboard.platformOverview}</p>
              <Link href="/admin" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.sidebar.adminOverview}</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatTile label={t.dashboard.statUsers} value={panels.admin.users.total} />
              <StatTile label={t.dashboard.statActiveUsers} value={panels.admin.users.active} />
              <StatTile label={t.dashboard.statPendingVerification} value={panels.admin.verification.pending} />
              <StatTile label={t.dashboard.statOpenReports} value={panels.admin.moderation.open_reports} />
              <StatTile label={t.dashboard.statCourses} value={panels.admin.academy.courses_total} />
              <StatTile label={t.dashboard.statQuizzes} value={panels.admin.quizzes.total} />
              <StatTile label={t.dashboard.statSubmittedAttempts} value={panels.admin.quizzes.submitted_attempts} />
              <StatTile label={t.dashboard.statPosts} value={panels.admin.moderation.posts} />
            </div>
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <p className="eyebrow">{t.dashboard.roleDistribution}</p>
              <ul className="mt-4 flex flex-col gap-2 text-[13px]">
                {panels.admin.roles.map((role) => (
                  <li key={role.slug} className="flex items-center justify-between gap-2 border-b border-hairline pb-2 last:border-b-0 last:pb-0">
                    <span className="text-charcoal">{role.name}</span>
                    <span className="font-medium text-ink ltr-numeric">{role.users} {t.admin.overview.usersLabel}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.admin.overview.recentActivity}</p>
                <Link href="/admin/audit-logs" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.admin.overview.viewAudit}</Link>
              </div>
              {panels.admin.recent_audit.length === 0 ? (
                <p className="mt-3 text-[13px] text-charcoal/65">{t.admin.overview.noActivity}</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-2.5">
                  {panels.admin.recent_audit.map((log) => (
                    <li key={log.id} className="rounded-lg border border-hairline bg-soft/40 px-3 py-2">
                      <p className="text-[12.5px] font-medium text-ink">{log.action}</p>
                      <p className="mt-0.5 text-[11.5px] text-charcoal/65">{log.description}</p>
                      <p className="mt-1 text-[11px] text-muted">{log.actor?.name ?? t.admin.audit.system} · {formatDateTime(log.createdAt, locale)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </section>
      )}

      <ClinicalPanels panels={panels} />
    </div>
  );
}

function ClinicalPanels({ panels }: { panels: DashboardData["panels"] }) {
  const { t, locale } = useI18n();
  const student = panels.student?.clinical;
  const professional = panels.professional?.clinical;
  const instructor = panels.instructor?.clinical;

  if (!student && !professional && !instructor) return null;

  const caseLink = (id: number, title: string) => (
    <li key={id}>
      <Link href={student && !professional && !instructor ? `/cases/${id}` : `/cases/${id}`} className="block rounded-lg border border-hairline bg-soft/40 px-3 py-2 hover:border-charcoal/25">
        <p className="line-clamp-2 text-[12.5px] font-medium text-ink">{title}</p>
      </Link>
    </li>
  );

  return (
    <section className="flex flex-col gap-5" aria-label={t.cases.navTitle}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[19px] font-medium tracking-tight text-ink">{t.cases.navTitle}</h3>
        <div className="flex flex-wrap gap-2">
          <Button href="/cases" size="sm" variant="secondary">{t.cases.panels.openLibrary}</Button>
          {student?.canAuthor !== false && <Button href="/dashboard/cases/new" size="sm" variant="secondary">{t.cases.authoring.newCase}</Button>}
        </div>
      </div>

      {student && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.recentlyViewed}</p>
              <Link href="/cases/browse" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.panels.exploreCases}</Link>
            </div>
            {student.recentlyViewed.length === 0 ? (
              <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.panels.noRecentCases}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {student.recentlyViewed.map((item) => caseLink(item.id, item.title))}
              </ul>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.savedCases}</p>
              <Link href="/dashboard/saved-cases" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.library.viewAll}</Link>
            </div>
            <p className="mt-3 text-2xl font-medium tracking-tight text-ink ltr-numeric">{student.savedCount}</p>
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.cases.panels.specialties}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {student.specialties.map((item) => (
                  <Link key={item.slug} href={`/cases/browse?specialty=${item.slug}`} className="rounded-full border border-hairline px-2.5 py-1 text-[11.5px] text-charcoal/75 hover:border-charcoal/40 hover:text-ink">
                    {item.name} <span className="text-muted ltr-numeric">{item.casesCount ?? 0}</span>
                  </Link>
                ))}
              </div>
            </div>
          </Card>
          <div className="lg:col-span-2">
            <CaseDiscussionActivity items={student.discussionActivity} locale={locale} />
          </div>
        </div>
      )}

      {professional && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.myCases}</p>
              <Link href="/dashboard/cases" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.panels.manageCases}</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label={t.cases.authoring.total} value={professional.myCases?.total ?? 0} />
              <StatTile label={t.cases.authoring.drafts} value={professional.myCases?.drafts ?? 0} />
              <StatTile label={t.cases.authoring.pending} value={professional.myCases?.pending ?? 0} />
              <StatTile label={t.cases.authoring.published} value={professional.myCases?.published ?? 0} />
            </div>
            {professional.myCases?.revisionRequested ? (
              <p className="mt-3 text-[12.5px] text-charcoal/75">{t.cases.authoring.revision}: <span className="font-medium text-ink ltr-numeric">{professional.myCases.revisionRequested}</span></p>
            ) : null}
          </Card>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.submittedCases}</p>
              <Link href="/dashboard/saved-cases" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.panels.savedCases} · <span className="ltr-numeric">{professional.savedCount}</span></Link>
            </div>
            {(professional.submittedCases ?? []).length === 0 ? (
              <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.authoring.empty}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {(professional.submittedCases ?? []).map((item) => caseLink(item.id, item.title || "—"))}
              </ul>
            )}
          </Card>
          <div className="lg:col-span-2">
            <CaseDiscussionActivity items={professional.discussionActivity} locale={locale} />
          </div>
        </div>
      )}

      {instructor && (
        <div className="grid gap-5 lg:grid-cols-2">
          {instructor.review && (
            <Card>
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow">{t.cases.panels.reviewStats}</p>
                <Link href="/dashboard/review" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.review.queue}</Link>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatTile label={t.cases.review.stats.pending} value={instructor.review.pending} />
                <StatTile label={t.cases.review.stats.underReview} value={instructor.review.underReview} />
                <StatTile label={t.cases.review.stats.published} value={instructor.review.published} />
                <StatTile label={t.cases.review.stats.reviewedByMe} value={instructor.review.reviewedByMe} />
              </div>
            </Card>
          )}
          {(instructor.recentReviews ?? []).length > 0 && (
            <Card>
              <p className="eyebrow">{t.cases.panels.reviewHistory}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {(instructor.recentReviews ?? []).map((item) => (
                  <li key={item.id}>
                    <Link href={`/dashboard/review/${item.caseId}`} className="block rounded-lg border border-hairline bg-soft/40 px-3 py-2 hover:border-charcoal/25">
                      <p className="truncate text-[12.5px] font-medium text-ink">{item.caseTitle ?? "—"}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{item.action.replace(/_/g, " ")} · {formatDateTime(item.createdAt, locale)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.publishedCases}</p>
              <Link href="/cases" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.panels.openLibrary}</Link>
            </div>
            {(instructor.publishedCases ?? []).length === 0 ? (
              <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.library.noCases}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {(instructor.publishedCases ?? []).map((item) => caseLink(item.id, item.title))}
              </ul>
            )}
          </Card>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.cases.panels.myCases}</p>
              <Link href="/dashboard/cases" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.panels.manageCases}</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label={t.cases.authoring.total} value={instructor.myCases?.total ?? 0} />
              <StatTile label={t.cases.authoring.drafts} value={instructor.myCases?.drafts ?? 0} />
              <StatTile label={t.cases.authoring.pending} value={instructor.myCases?.pending ?? 0} />
              <StatTile label={t.cases.authoring.published} value={instructor.myCases?.published ?? 0} />
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}

function CaseDiscussionActivity({ items, locale }: { items: Array<{ id: number; body: string; caseId: number; caseTitle: string | null; createdAt: string | null }>; locale: "ku" | "ar" | "en" }) {
  const { t } = useI18n();
  return (
    <Card>
      <p className="eyebrow">{t.cases.panels.discussionActivity}</p>
      {items.length === 0 ? (
        <p className="mt-3 text-[13px] text-charcoal/65">{t.cases.panels.noDiscussion}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/cases/${item.caseId}#discussion`} className="block rounded-lg border border-hairline bg-soft/40 px-3 py-2 hover:border-charcoal/25">
                <p className="line-clamp-2 text-[12.5px] text-charcoal">{item.body}</p>
                <p className="mt-1 text-[11px] text-muted">{item.caseTitle ?? "—"} · {formatDateTime(item.createdAt, locale)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function CommunityActivityPanel({ activity }: { activity: { posts: Array<{ id: number; body: string; likesCount: number; commentsCount: number; createdAt: string | null }>; comments: Array<{ id: number; body: string; postId: number; createdAt: string | null }> } }) {
  const { t, locale } = useI18n();
  if (activity.posts.length === 0 && activity.comments.length === 0) {
    return (
      <Card>
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">{t.dashboard.communityActivity}</p>
          <Link href="/community" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.openCommunity}</Link>
        </div>
        <p className="mt-3 text-[13px] text-charcoal/65">{t.dashboard.noCommunityActivity}</p>
      </Card>
    );
  }
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">{t.dashboard.communityActivity}</p>
        <Link href="/community" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.dashboard.openCommunity}</Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.community.feed.post}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {activity.posts.map((post) => (
              <li key={post.id}>
                <Link href={`/community/${post.id}`} className="block rounded-lg border border-hairline bg-soft/40 px-3 py-2 hover:border-charcoal/25">
                  <p className="line-clamp-2 text-[12.5px] text-charcoal">{post.body}</p>
                  <p className="mt-1 text-[11px] text-muted ltr-numeric">♥ {post.likesCount} · 💬 {post.commentsCount} · {formatDateTime(post.createdAt, locale)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.community.feed.comment}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {activity.comments.map((comment) => (
              <li key={comment.id}>
                <Link href={`/community/${comment.postId}`} className="block rounded-lg border border-hairline bg-soft/40 px-3 py-2 hover:border-charcoal/25">
                  <p className="line-clamp-2 text-[12.5px] text-charcoal">{comment.body}</p>
                  <p className="mt-1 text-[11px] text-muted">{formatDateTime(comment.createdAt, locale)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
