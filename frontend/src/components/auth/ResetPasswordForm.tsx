"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { isStrongPassword } from "@/lib/validation";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Spinner } from "@/components/ui/Spinner";
import { AuthShell } from "./AuthShell";

export function ResetPasswordForm({ token, email }: { token: string; email: string }) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const missingLink = !token || !email;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    if (!isStrongPassword(password)) nextErrors.password = t.auth.reset.validationPasswordWeak;
    if (password !== confirmation) nextErrors.password_confirmation = t.auth.reset.validationMismatch;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        token,
        email,
        password,
        password_confirmation: confirmation,
      });
      setDone(true);
    } catch (err) {
      setFormError(describeApiError(err, t));
      if (err && typeof err === "object" && "errors" in err) {
        const apiErrors = (err as { errors?: Record<string, string[]> }).errors ?? {};
        const mapped: Record<string, string> = {};
        if (apiErrors.password?.[0]) mapped.password = apiErrors.password[0];
        if (apiErrors.email?.[0]) mapped.email = apiErrors.email[0];
        setErrors(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell eyebrow={t.auth.reset.title} title={done ? t.auth.reset.successTitle : t.auth.reset.title} subtitle={done ? undefined : t.auth.reset.subtitle}>
      {done ? (
        <div className="flex flex-col gap-5">
          <Alert tone="success">{t.auth.reset.successBody}</Alert>
          <Button href="/sign-in" size="lg" className="w-full">
            {t.auth.reset.goSignIn}
          </Button>
        </div>
      ) : missingLink ? (
        <div className="flex flex-col gap-5">
          <Alert tone="error">{t.auth.reset.invalidLink}</Alert>
          <Button href="/forgot-password" variant="secondary" size="lg" className="w-full">
            {t.auth.forgot.submit}
          </Button>
          <p className="text-center text-[13px]">
            <Link href="/sign-in" className="font-medium text-ink underline-offset-4 hover:underline">
              {t.auth.common.backToSignIn}
            </Link>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          {formError && <Alert tone="error">{formError}</Alert>}
          {errors.email && <Alert tone="error">{errors.email}</Alert>}

          <Field label={t.auth.common.email} htmlFor="reset-email">
            <input
              id="reset-email"
              type="email"
              value={email}
              readOnly
              className="h-11 w-full rounded-lg border border-hairline bg-mist px-3.5 text-sm text-charcoal"
            />
          </Field>

          <Field label={t.auth.common.password} htmlFor="password" error={errors.password} required>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              placeholder={t.auth.common.passwordPlaceholder}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              hasError={Boolean(errors.password)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby="reset-password-hint"
              required
            />
          </Field>
          <Field label={t.auth.common.confirmPassword} htmlFor="password_confirmation" error={errors.password_confirmation} required>
            <PasswordInput
              id="password_confirmation"
              name="password_confirmation"
              autoComplete="new-password"
              placeholder={t.auth.common.confirmPlaceholder}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              hasError={Boolean(errors.password_confirmation)}
              aria-invalid={Boolean(errors.password_confirmation)}
              required
            />
          </Field>
          <p id="reset-password-hint" className="-mt-2 text-[12px] leading-relaxed text-muted">
            {t.auth.common.passwordHint}
          </p>

          <Button type="submit" size="lg" disabled={submitting} className="w-full">
            {submitting ? (
              <>
                <Spinner /> {t.common.processing}
              </>
            ) : (
              t.auth.reset.submit
            )}
          </Button>
          <p className="text-center text-[13px]">
            <Link href="/sign-in" className="font-medium text-ink underline-offset-4 hover:underline">
              {t.auth.common.backToSignIn}
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
