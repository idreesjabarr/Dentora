"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { profileApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { initials } from "@/components/dashboard/ProfileMenu";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";

interface ProfileFormState {
  full_name: string;
  username: string;
  bio: string;
  professional_title: string;
  university: string;
  academic_year: string;
  graduation_year: string;
  specialisation: string;
  qualifications: string;
  country: string;
  city: string;
  contact_email: string;
  contact_phone: string;
  show_contact_email: boolean;
  show_contact_phone: boolean;
}

export default function ProfilePage() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<ProfileFormState>(() => ({
    full_name: user?.profile?.fullName ?? user?.name ?? "",
    username: user?.profile?.username ?? "",
    bio: user?.profile?.bio ?? "",
    professional_title: user?.profile?.professionalTitle ?? "",
    university: user?.profile?.university ?? "",
    academic_year: user?.profile?.academicYear ? String(user.profile.academicYear) : "",
    graduation_year: user?.profile?.graduationYear ? String(user.profile.graduationYear) : "",
    specialisation: user?.profile?.specialisation ?? "",
    qualifications: user?.profile?.qualifications ?? "",
    country: user?.profile?.country ?? "",
    city: user?.profile?.city ?? "",
    contact_email: user?.profile?.contactEmail ?? "",
    contact_phone: user?.profile?.contactPhone ?? "",
    show_contact_email: user?.profile?.showContactEmail ?? false,
    show_contact_phone: user?.profile?.showContactPhone ?? false,
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);

  if (!user) return null;

  const isStudent = user.accountType === "student";
  const isDentist = user.accountType === "dentist" || user.accountType === "specialist";
  const isInstructor = user.accountType === "instructor";
  const isProfessional = !isStudent;
  const profile = user.profile;
  const completion = user.profileCompletion;
  const status = profile?.verificationStatus ?? "unverified";

  const statusText =
    status === "verified" ? t.profile.statusVerified
      : status === "pending" ? t.profile.statusPending
        : status === "rejected" ? t.profile.statusRejected
          : status === "not_applicable" ? t.profile.statusNotApplicable
            : t.profile.statusUnverified;

  function update<K extends keyof ProfileFormState>(field: K, value: ProfileFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field as string];
      return next;
    });
  }

  async function handleAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setUploadError(t.profile.avatarHint);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError(t.profile.avatarHint);
      return;
    }
    setUploading(true);
    try {
      const updated = await profileApi.uploadAvatar(file);
      setUser(updated);
    } catch (err) {
      setUploadError(describeApiError(err, t));
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSavedMessage(null);
    const nextErrors: Record<string, string> = {};
    if (!form.full_name.trim()) nextErrors.full_name = t.auth.signUp.validationRequired;
    if (!form.country.trim()) nextErrors.country = t.auth.signUp.validationRequired;
    if (!form.city.trim()) nextErrors.city = t.auth.signUp.validationRequired;
    if (isStudent) {
      if (!form.university.trim()) nextErrors.university = t.auth.signUp.validationRequired;
      if (!form.academic_year) nextErrors.academic_year = t.auth.signUp.validationAcademicYear;
    }
    if (isDentist) {
      if (!form.university.trim()) nextErrors.university = t.auth.signUp.validationRequired;
      if (!form.specialisation.trim()) nextErrors.specialisation = t.auth.signUp.validationRequired;
      if (!form.qualifications.trim()) nextErrors.qualifications = t.auth.signUp.validationRequired;
    }
    if (isInstructor && !form.specialisation.trim()) {
      nextErrors.specialisation = t.auth.signUp.validationRequired;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const updated = await profileApi.update({
        full_name: form.full_name.trim(),
        username: form.username.trim() || null,
        bio: form.bio.trim() || null,
        professional_title: form.professional_title.trim() || null,
        university: form.university.trim() || undefined,
        academic_year: isStudent ? Number(form.academic_year) : undefined,
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        specialisation: form.specialisation.trim() || undefined,
        qualifications: form.qualifications.trim() || undefined,
        country: form.country.trim(),
        city: form.city.trim(),
        contact_email: form.contact_email.trim() || null,
        contact_phone: form.contact_phone.trim() || null,
        show_contact_email: form.show_contact_email,
        show_contact_phone: form.show_contact_phone,
      });
      setUser(updated);
      setSavedMessage(t.profile.saved);
    } catch (err) {
      setFormError(describeApiError(err, t));
      if (err && typeof err === "object" && "errors" in err) {
        const apiErrors = (err as { errors?: Record<string, string[]> }).errors ?? {};
        const mapped: Record<string, string> = {};
        Object.entries(apiErrors).forEach(([field, messages]) => {
          if (messages?.[0]) mapped[field] = messages[0];
        });
        setErrors(mapped);
      }
    } finally {
      setSaving(false);
    }
  }

  async function requestVerification() {
    setRequesting(true);
    setVerificationError(null);
    setVerificationMessage(null);
    try {
      const updated = await profileApi.requestVerification();
      setUser(updated);
      setVerificationMessage(t.profile.requested);
    } catch (err) {
      setVerificationError(describeApiError(err, t));
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.profile.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.profile.title}</h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-7">
            <div className="flex flex-col items-start gap-5 border-b border-hairline pb-6 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-hairline bg-mist">
                {profile?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatarUrl} alt={t.profile.avatarLabel} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xl font-medium text-charcoal">{initials(user.name)}</span>
                )}
              </div>
              <div>
                <p className="text-[14px] font-medium text-ink">{t.profile.avatarLabel}</p>
                <p className="mt-1 text-[12px] text-muted">{t.profile.avatarHint}</p>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleAvatar} aria-label={t.profile.avatarLabel} />
                <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => fileInput.current?.click()} disabled={uploading}>
                  {uploading ? <Spinner /> : null}
                  {uploading ? t.profile.uploading : t.profile.upload}
                </Button>
                {uploadError && <p className="mt-2 text-[12px] text-charcoal">{uploadError}</p>}
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[15px] font-medium text-ink">{t.profile.personalSection}</h3>
                <Badge tone="outline">{t.auth.accountTypes[user.accountType].title}</Badge>
              </div>
              {formError && <Alert tone="error">{formError}</Alert>}
              {savedMessage && <Alert tone="success">{savedMessage}</Alert>}

              <p className="text-[12px] text-muted">{t.profile.sectionHint}</p>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t.auth.common.fullName} htmlFor="profile-full_name" error={errors.full_name} required>
                  <Input id="profile-full_name" value={form.full_name} onChange={(event) => update("full_name", event.target.value)} hasError={Boolean(errors.full_name)} autoComplete="name" required />
                </Field>
                <Field label={t.profile.username} htmlFor="profile-username" error={errors.username} hint={t.profile.usernameHint} optionalLabel={t.common.optional}>
                  <Input id="profile-username" value={form.username} onChange={(event) => update("username", event.target.value)} hasError={Boolean(errors.username)} dir="ltr" autoComplete="username" />
                </Field>
              </div>

              <Field label={t.profile.emailLabel} htmlFor="profile-email" hint={t.profile.emailReadOnly}>
                <div className="flex flex-col gap-2 xs:flex-row xs:items-center">
                  <input id="profile-email" type="email" value={user.email} readOnly className="h-11 w-full rounded-lg border border-hairline bg-mist px-3.5 text-sm text-charcoal" />
                  <Badge tone={user.emailVerified ? "dark" : "neutral"} className="shrink-0 self-start xs:self-auto">
                    {user.emailVerified ? t.profile.emailVerified : t.profile.emailNotVerified}
                  </Badge>
                </div>
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t.profile.professionalTitle} htmlFor="profile-professional_title" error={errors.professional_title} optionalLabel={t.common.optional}>
                  <Input id="profile-professional_title" value={form.professional_title} onChange={(event) => update("professional_title", event.target.value)} placeholder={t.profile.professionalTitlePlaceholder} hasError={Boolean(errors.professional_title)} />
                </Field>
                <Field label={t.profile.bio} htmlFor="profile-bio" error={errors.bio} optionalLabel={t.common.optional}>
                  <Textarea id="profile-bio" value={form.bio} onChange={(event) => update("bio", event.target.value)} placeholder={t.profile.bioPlaceholder} hasError={Boolean(errors.bio)} maxLength={500} />
                </Field>
              </div>

              {isStudent && (
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field label={t.auth.common.university} htmlFor="profile-university" error={errors.university} required>
                    <Input id="profile-university" value={form.university} onChange={(event) => update("university", event.target.value)} hasError={Boolean(errors.university)} required />
                  </Field>
                  <Field label={t.auth.common.academicYear} htmlFor="profile-academic_year" error={errors.academic_year} required>
                    <Select id="profile-academic_year" value={form.academic_year} onChange={(event) => update("academic_year", event.target.value)} hasError={Boolean(errors.academic_year)} required>
                      <option value="">{t.auth.academicYears.placeholder}</option>
                      <option value="1">{t.auth.academicYears.y1}</option>
                      <option value="2">{t.auth.academicYears.y2}</option>
                      <option value="3">{t.auth.academicYears.y3}</option>
                      <option value="4">{t.auth.academicYears.y4}</option>
                      <option value="5">{t.auth.academicYears.y5}</option>
                      <option value="6">{t.auth.academicYears.y6}</option>
                    </Select>
                  </Field>
                  <Field label={t.profile.graduationYear} htmlFor="profile-graduation_year" error={errors.graduation_year} optionalLabel={t.common.optional}>
                    <Input id="profile-graduation_year" type="number" inputMode="numeric" min={1950} max={new Date().getFullYear() + 1} value={form.graduation_year} onChange={(event) => update("graduation_year", event.target.value)} hasError={Boolean(errors.graduation_year)} />
                  </Field>
                </div>
              )}

              {isProfessional && (
                <>
                  <h3 className="mt-1 border-t border-hairline pt-6 text-[15px] font-medium text-ink">{t.profile.professionalSection}</h3>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={t.auth.common.specialisation} htmlFor="profile-specialisation" error={errors.specialisation} required>
                      <Input id="profile-specialisation" value={form.specialisation} onChange={(event) => update("specialisation", event.target.value)} hasError={Boolean(errors.specialisation)} required />
                    </Field>
                    <Field label={t.auth.common.university} htmlFor="profile-university" error={errors.university} required={isDentist} optionalLabel={t.common.optional}>
                      <Input id="profile-university" value={form.university} onChange={(event) => update("university", event.target.value)} hasError={Boolean(errors.university)} required={isDentist} />
                    </Field>
                  </div>
                  <Field label={t.auth.common.qualifications} htmlFor="profile-qualifications" error={errors.qualifications} required={isDentist} optionalLabel={t.common.optional}>
                    <Textarea id="profile-qualifications" value={form.qualifications} onChange={(event) => update("qualifications", event.target.value)} hasError={Boolean(errors.qualifications)} required={isDentist} />
                  </Field>
                  <Field label={t.profile.graduationYear} htmlFor="profile-graduation_year" error={errors.graduation_year} optionalLabel={t.common.optional}>
                    <Input id="profile-graduation_year" type="number" inputMode="numeric" min={1950} max={new Date().getFullYear() + 1} value={form.graduation_year} onChange={(event) => update("graduation_year", event.target.value)} hasError={Boolean(errors.graduation_year)} />
                  </Field>
                </>
              )}

              <h3 className="mt-1 border-t border-hairline pt-6 text-[15px] font-medium text-ink">{t.profile.contactSection}</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t.auth.common.country} htmlFor="profile-country" error={errors.country} required>
                  <Input id="profile-country" value={form.country} onChange={(event) => update("country", event.target.value)} hasError={Boolean(errors.country)} autoComplete="country-name" required />
                </Field>
                <Field label={t.auth.common.city} htmlFor="profile-city" error={errors.city} required>
                  <Input id="profile-city" value={form.city} onChange={(event) => update("city", event.target.value)} hasError={Boolean(errors.city)} autoComplete="address-level2" required />
                </Field>
              </div>

              <div className="grid gap-5 border-t border-hairline pt-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <h3 className="text-[14px] font-medium text-ink">{t.profile.privacyTitle}</h3>
                  <p className="mt-1 text-[12px] text-muted">{t.profile.privacyHint}</p>
                </div>
                <Field label={t.profile.contactEmail} htmlFor="profile-contact_email" error={errors.contact_email} optionalLabel={t.common.optional}>
                  <Input id="profile-contact_email" type="email" value={form.contact_email} onChange={(event) => update("contact_email", event.target.value)} hasError={Boolean(errors.contact_email)} dir="ltr" />
                </Field>
                <Field label={t.profile.contactPhone} htmlFor="profile-contact_phone" error={errors.contact_phone} optionalLabel={t.common.optional}>
                  <Input id="profile-contact_phone" value={form.contact_phone} onChange={(event) => update("contact_phone", event.target.value)} hasError={Boolean(errors.contact_phone)} dir="ltr" />
                </Field>
                <label className="flex items-start gap-2.5 text-[13px] text-charcoal">
                  <input type="checkbox" checked={form.show_contact_email} onChange={(event) => update("show_contact_email", event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-hairline" />
                  {t.profile.showContactEmail}
                </label>
                <label className="flex items-start gap-2.5 text-[13px] text-charcoal">
                  <input type="checkbox" checked={form.show_contact_phone} onChange={(event) => update("show_contact_phone", event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-hairline" />
                  {t.profile.showContactPhone}
                </label>
              </div>

              <div className="flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:items-center sm:justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner /> {t.profile.saving}
                    </>
                  ) : (
                    t.common.save
                  )}
                </Button>
              </div>
            </form>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
            <p className="eyebrow">{t.profile.completionTitle}</p>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-medium tracking-tight text-ink ltr-numeric">{completion?.percent ?? 0}%</span>
              <span className="text-[12px] text-muted">{t.dashboard.completionOf}</span>
            </div>
            <ProgressBar value={completion?.percent ?? 0} label={t.profile.completionTitle} className="mt-3" />
            {completion && completion.missing.length > 0 && (
              <div className="mt-3">
                <p className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-muted">{t.profile.completionMissing}</p>
                <p className="mt-1 text-[12px] text-charcoal/70">{completion.missing.join(", ")}</p>
              </div>
            )}
            {profile?.username && (
              <Link href={`/u/${profile.username}`} className="mt-4 inline-flex text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">
                {t.profile.viewPublicProfile}
              </Link>
            )}
            {!profile?.username && <p className="mt-3 text-[12px] text-muted">{t.profile.publicProfileUnavailable}</p>}
          </section>

          <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
            <p className="eyebrow">{t.profile.verificationTitle}</p>
            <div className="mt-3 flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${status === "verified" ? "bg-ink" : status === "pending" ? "bg-muted" : "bg-line"}`} aria-hidden="true" />
              <p className="text-[17px] font-medium text-ink">{isProfessional ? statusText : t.profile.statusNotApplicable}</p>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-charcoal/65">{t.profile.verificationHint}</p>

            {profile?.verificationNote && (
              <p className="mt-3 rounded-lg bg-soft px-3 py-2 text-[12px] text-charcoal">
                {t.profile.reviewedNote}: {profile.verificationNote}
              </p>
            )}

            {verificationMessage && <Alert tone="success" className="mt-4">{verificationMessage}</Alert>}
            {verificationError && <Alert tone="error" className="mt-4">{verificationError}</Alert>}

            {isProfessional && (status === "unverified" || status === "rejected") && (
              <Button type="button" variant="secondary" className="mt-4 w-full" onClick={() => void requestVerification()} disabled={requesting}>
                {requesting ? <Spinner /> : null}
                {t.profile.requestVerification}
              </Button>
            )}
            {status === "pending" && <p className="mt-4 text-[12.5px] leading-relaxed text-charcoal/70">{t.dashboard.verificationPendingBody}</p>}
            {status === "verified" && <p className="mt-4 text-[12.5px] leading-relaxed text-charcoal/70">{t.dashboard.verificationVerifiedBody}</p>}
          </section>

          <section className="rounded-2xl border border-hairline bg-soft p-5 sm:p-6">
            <p className="eyebrow">{t.profile.accountTypeLabel}</p>
            <p className="mt-2 text-[15px] font-medium text-ink">{t.auth.accountTypes[user.accountType].title}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-charcoal/65">{t.auth.accountTypes[user.accountType].description}</p>
            <dl className="mt-4 flex flex-col gap-2 border-t border-hairline pt-4 text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">{t.dashboard.roleLabel}</dt>
                <dd className="font-medium text-charcoal">{user.roles[0]?.name ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">{t.profile.verificationStatus}</dt>
                <dd className="font-medium text-charcoal">{isProfessional ? statusText : t.profile.statusNotApplicable}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
