"use client";

import { use, useCallback, useEffect, useState } from "react";
import { ApiError, publicProfileApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { PublicProfile } from "@/lib/types";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";

export default function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = use(params);
  const { t, locale } = useI18n();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setProfile(await publicProfileApi.get(username));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [username, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        {loading ? (
          <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>
        ) : notFound ? (
          <EmptyState title={t.publicProfile.notFound} body={t.publicProfile.notFoundBody} action={<Button href="/" variant="secondary" size="sm">{t.publicProfile.backHome}</Button>} />
        ) : error || !profile ? (
          <div className="flex flex-col gap-3">
            <Alert tone="error">{error ?? t.common.error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        ) : (
          <article className="rounded-3xl border border-hairline bg-paper p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-hairline bg-mist text-xl font-medium text-charcoal">
                {profile.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatarUrl} alt={profile.fullName} className="h-full w-full object-cover" />
                ) : profile.fullName.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-medium tracking-tight text-ink">{profile.fullName}</h1>
                {profile.username && <p className="mt-1 text-[13px] text-muted">@{profile.username}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{t.auth.accountTypes[profile.accountType].title}</Badge>
                  {profile.verified ? <Badge tone="dark">{t.publicProfile.verified}</Badge> : <Badge>{t.publicProfile.unverified}</Badge>}
                  {profile.professionalTitle && <Badge>{profile.professionalTitle}</Badge>}
                </div>
              </div>
            </div>

            {profile.bio && (
              <section className="mt-6 border-t border-hairline pt-5">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">{t.publicProfile.bio}</h2>
                <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-7 text-charcoal/75">{profile.bio}</p>
              </section>
            )}

            <dl className="mt-6 grid gap-4 border-t border-hairline pt-5 text-[13px] sm:grid-cols-2">
              {profile.specialisation && (
                <div><dt className="text-muted">{t.publicProfile.specialisation}</dt><dd className="mt-0.5 font-medium text-charcoal">{profile.specialisation}</dd></div>
              )}
              {profile.university && (
                <div><dt className="text-muted">{t.publicProfile.university}</dt><dd className="mt-0.5 font-medium text-charcoal">{profile.university}</dd></div>
              )}
              {profile.graduationYear && (
                <div><dt className="text-muted">{t.publicProfile.graduationYear}</dt><dd className="mt-0.5 font-medium text-charcoal ltr-numeric">{profile.graduationYear}</dd></div>
              )}
              {profile.academicYear && (
                <div><dt className="text-muted">{t.publicProfile.academicYear}</dt><dd className="mt-0.5 font-medium text-charcoal ltr-numeric">{profile.academicYear}</dd></div>
              )}
              {(profile.country || profile.city) && (
                <div><dt className="text-muted">{t.publicProfile.location}</dt><dd className="mt-0.5 font-medium text-charcoal">{[profile.city, profile.country].filter(Boolean).join(", ")}</dd></div>
              )}
              {profile.qualifications && (
                <div className="sm:col-span-2"><dt className="text-muted">{t.publicProfile.qualifications}</dt><dd className="mt-0.5 whitespace-pre-wrap font-medium text-charcoal">{profile.qualifications}</dd></div>
              )}
              {profile.joinedAt && (
                <div><dt className="text-muted">{t.publicProfile.memberSince}</dt><dd className="mt-0.5 font-medium text-charcoal">{formatDateTime(profile.joinedAt, locale)}</dd></div>
              )}
            </dl>

            {(profile.contactEmail || profile.contactPhone) && (
              <section className="mt-6 border-t border-hairline pt-5">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">{t.publicProfile.contact}</h2>
                <div className="mt-2 flex flex-col gap-1 text-[13px] text-charcoal">
                  {profile.contactEmail && <a href={`mailto:${profile.contactEmail}`} className="underline-offset-4 hover:underline">{profile.contactEmail}</a>}
                  {profile.contactPhone && <span className="ltr-numeric">{profile.contactPhone}</span>}
                </div>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
