"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ACCOUNT_TYPES, authApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { validateSignUp, type SignUpValues } from "@/lib/validation";
import { cn } from "@/lib/cn";
import type { AccountType } from "@/lib/types";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { AuthShell } from "./AuthShell";

const EMPTY: SignUpValues = {
  account_type: "",
  full_name: "",
  email: "",
  password: "",
  password_confirmation: "",
  university: "",
  academic_year: "",
  specialisation: "",
  qualifications: "",
  country: "",
  city: "",
};

export function SignUpForm({ initialType }: { initialType?: string }) {
  const { t, locale } = useI18n();
  const { user, loading: authLoading, setUser } = useAuth();
  const router = useRouter();
  const [values, setValues] = useState<SignUpValues>({
    ...EMPTY,
    account_type: initialType && (ACCOUNT_TYPES as string[]).includes(initialType) ? initialType : "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user) router.replace("/dashboard");
  }, [authLoading, user, router]);

  const update = (field: keyof SignUpValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const type = values.account_type as AccountType | "";
  const isProfessional = type === "dentist" || type === "specialist";

  const accountTypeOptions = useMemo(
    () =>
      ACCOUNT_TYPES.map((code) => ({
        code,
        title: t.auth.accountTypes[code].title,
        description: t.auth.accountTypes[code].description,
      })),
    [t],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const nextErrors = validateSignUp(values, t);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(t.auth.errors.validation);
      return;
    }

    setSubmitting(true);
    try {
      const created = await authApi.register({
        full_name: values.full_name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        password_confirmation: values.password_confirmation,
        account_type: values.account_type as AccountType,
        university: values.university.trim() || undefined,
        academic_year: values.account_type === "student" ? Number(values.academic_year) : undefined,
        specialisation: values.specialisation.trim() || undefined,
        qualifications: values.qualifications.trim() || undefined,
        country: values.country.trim(),
        city: values.city.trim(),
        locale,
      });
      setUser(created);
      router.replace("/dashboard");
    } catch (error) {
      const message = describeApiError(error, t);
      setFormError(message);
      if (error && typeof error === "object" && "errors" in error) {
        const apiErrors = (error as { errors?: Record<string, string[]> }).errors ?? {};
        setErrors((current) => {
          const next = { ...current };
          Object.entries(apiErrors).forEach(([field, messages]) => {
            if (messages?.[0] && field in next) next[field] = messages[0];
          });
          return next;
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell eyebrow={t.auth.signUp.title} title={t.auth.signUp.title} subtitle={t.auth.signUp.subtitle}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {formError && <Alert tone="error">{formError}</Alert>}

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-charcoal">{t.auth.common.accountType}</legend>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={t.auth.common.accountType}>
            {accountTypeOptions.map((option) => {
              const selected = values.account_type === option.code;
              return (
                <label
                  key={option.code}
                  className={cn(
                    "relative flex cursor-pointer flex-col gap-1 rounded-xl border p-3.5 transition-all",
                    selected ? "border-ink bg-soft ring-1 ring-ink" : "border-hairline bg-paper hover:border-charcoal/35",
                  )}
                >
                  <input
                    type="radio"
                    name="account_type"
                    value={option.code}
                    checked={selected}
                    onChange={() => update("account_type", option.code)}
                    className="sr-only"
                  />
                  <span className="text-[13.5px] font-medium text-ink">{option.title}</span>
                  <span className="text-[11.5px] leading-snug text-muted">{option.description}</span>
                </label>
              );
            })}
          </div>
          {errors.account_type && (
            <p role="alert" className="mt-2 text-[12px] font-medium text-charcoal">
              {errors.account_type}
            </p>
          )}
        </fieldset>

        <Field label={t.auth.common.fullName} htmlFor="full_name" error={errors.full_name} required>
          <Input
            id="full_name"
            name="full_name"
            autoComplete="name"
            placeholder={t.auth.common.fullNamePlaceholder}
            value={values.full_name}
            onChange={(event) => update("full_name", event.target.value)}
            hasError={Boolean(errors.full_name)}
            aria-invalid={Boolean(errors.full_name)}
            required
          />
        </Field>

        <Field label={t.auth.common.email} htmlFor="email" error={errors.email} required>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t.auth.common.emailPlaceholder}
            value={values.email}
            onChange={(event) => update("email", event.target.value)}
            hasError={Boolean(errors.email)}
            aria-invalid={Boolean(errors.email)}
            required
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t.auth.common.password} htmlFor="password" error={errors.password} required>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              placeholder={t.auth.common.passwordPlaceholder}
              value={values.password}
              onChange={(event) => update("password", event.target.value)}
              hasError={Boolean(errors.password)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby="password-hint"
              required
            />
          </Field>
          <Field label={t.auth.common.confirmPassword} htmlFor="password_confirmation" error={errors.password_confirmation} required>
            <PasswordInput
              id="password_confirmation"
              name="password_confirmation"
              autoComplete="new-password"
              placeholder={t.auth.common.confirmPlaceholder}
              value={values.password_confirmation}
              onChange={(event) => update("password_confirmation", event.target.value)}
              hasError={Boolean(errors.password_confirmation)}
              aria-invalid={Boolean(errors.password_confirmation)}
              required
            />
          </Field>
        </div>
        <p id="password-hint" className="-mt-2 text-[12px] leading-relaxed text-muted">
          {t.auth.common.passwordHint}
        </p>

        {type === "student" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t.auth.common.university} htmlFor="university" error={errors.university} required>
              <Input
                id="university"
                name="university"
                autoComplete="organization"
                placeholder={t.auth.common.universityPlaceholder}
                value={values.university}
                onChange={(event) => update("university", event.target.value)}
                hasError={Boolean(errors.university)}
                aria-invalid={Boolean(errors.university)}
                required
              />
            </Field>
            <Field label={t.auth.common.academicYear} htmlFor="academic_year" error={errors.academic_year} required>
              <Select
                id="academic_year"
                name="academic_year"
                value={values.academic_year}
                onChange={(event) => update("academic_year", event.target.value)}
                hasError={Boolean(errors.academic_year)}
                aria-invalid={Boolean(errors.academic_year)}
                required
              >
                <option value="">{t.auth.academicYears.placeholder}</option>
                <option value="1">{t.auth.academicYears.y1}</option>
                <option value="2">{t.auth.academicYears.y2}</option>
                <option value="3">{t.auth.academicYears.y3}</option>
                <option value="4">{t.auth.academicYears.y4}</option>
                <option value="5">{t.auth.academicYears.y5}</option>
                <option value="6">{t.auth.academicYears.y6}</option>
              </Select>
            </Field>
          </div>
        )}

        {(isProfessional || type === "instructor") && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t.auth.common.specialisation} htmlFor="specialisation" error={errors.specialisation} required>
                <Input
                  id="specialisation"
                  name="specialisation"
                  placeholder={t.auth.common.specialisationPlaceholder}
                  value={values.specialisation}
                  onChange={(event) => update("specialisation", event.target.value)}
                  hasError={Boolean(errors.specialisation)}
                  aria-invalid={Boolean(errors.specialisation)}
                  required
                />
              </Field>
              <Field label={t.auth.common.university} htmlFor="university" error={errors.university} required={isProfessional} optionalLabel={t.common.optional}>
                <Input
                  id="university"
                  name="university"
                  placeholder={t.auth.common.universityPlaceholder}
                  value={values.university}
                  onChange={(event) => update("university", event.target.value)}
                  hasError={Boolean(errors.university)}
                  aria-invalid={Boolean(errors.university)}
                  required={isProfessional}
                />
              </Field>
            </div>
            <Field
              label={t.auth.common.qualifications}
              htmlFor="qualifications"
              error={errors.qualifications}
              required={isProfessional}
              optionalLabel={t.common.optional}
            >
              <Textarea
                id="qualifications"
                name="qualifications"
                placeholder={t.auth.common.qualificationsPlaceholder}
                value={values.qualifications}
                onChange={(event) => update("qualifications", event.target.value)}
                hasError={Boolean(errors.qualifications)}
                aria-invalid={Boolean(errors.qualifications)}
                required={isProfessional}
              />
            </Field>
          </>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t.auth.common.country} htmlFor="country" error={errors.country} required>
            <Input
              id="country"
              name="country"
              autoComplete="country-name"
              placeholder={t.auth.common.countryPlaceholder}
              value={values.country}
              onChange={(event) => update("country", event.target.value)}
              hasError={Boolean(errors.country)}
              aria-invalid={Boolean(errors.country)}
              required
            />
          </Field>
          <Field label={t.auth.common.city} htmlFor="city" error={errors.city} required>
            <Input
              id="city"
              name="city"
              autoComplete="address-level2"
              placeholder={t.auth.common.cityPlaceholder}
              value={values.city}
              onChange={(event) => update("city", event.target.value)}
              hasError={Boolean(errors.city)}
              aria-invalid={Boolean(errors.city)}
              required
            />
          </Field>
        </div>

        <p className="rounded-lg border border-hairline bg-soft px-3.5 py-3 text-[12px] leading-relaxed text-charcoal/70">
          {t.auth.signUp.verificationNote}
        </p>

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? (
            <>
              <Spinner /> {t.auth.common.creatingAccount}
            </>
          ) : (
            t.auth.signUp.submit
          )}
        </Button>

        <p className="text-center text-[13px] text-charcoal/70">
          {t.auth.common.alreadyAccount}{" "}
          <Link href="/sign-in" className="font-medium text-ink underline-offset-4 hover:underline">
            {t.nav.signIn}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
