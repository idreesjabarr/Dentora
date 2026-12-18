"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { isValidEmail } from "@/lib/validation";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { AuthShell } from "./AuthShell";

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!email.trim()) {
      setError(t.auth.signUp.validationEmailRequired);
      return;
    }
    if (!isValidEmail(email)) {
      setError(t.auth.signUp.validationEmailInvalid);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await authApi.forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setFormError(describeApiError(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell eyebrow={t.auth.forgot.title} title={sent ? t.auth.forgot.successTitle : t.auth.forgot.title} subtitle={sent ? undefined : t.auth.forgot.subtitle}>
      {sent ? (
        <div className="flex flex-col gap-5">
          <Alert tone="success">{t.auth.forgot.successBody}</Alert>
          <Button href="/sign-in" variant="secondary" size="lg" className="w-full">
            {t.auth.common.backToSignIn}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          {formError && <Alert tone="error">{formError}</Alert>}
          <Field label={t.auth.common.email} htmlFor="email" error={error ?? undefined} required>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder={t.auth.common.emailPlaceholder}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              hasError={Boolean(error)}
              aria-invalid={Boolean(error)}
              required
            />
          </Field>
          <Button type="submit" size="lg" disabled={submitting} className="w-full">
            {submitting ? (
              <>
                <Spinner /> {t.auth.common.sending}
              </>
            ) : (
              t.auth.forgot.submit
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
