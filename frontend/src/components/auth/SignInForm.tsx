"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { describeApiError } from "@/lib/errors";
import { validateSignIn } from "@/lib/validation";
import { authApi } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";

export function SignInForm() {
  const { t } = useI18n();
  const { user, loading: authLoading, setUser } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user) router.replace("/dashboard");
  }, [authLoading, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const nextErrors = validateSignIn({ email, password }, t);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const signedIn = await authApi.login(email.trim().toLowerCase(), password, remember);
      setUser(signedIn);
      router.replace("/dashboard");
    } catch (error) {
      setFormError(describeApiError(error, t));
      if (error && typeof error === "object" && "errors" in error) {
        const apiErrors = (error as { errors?: Record<string, string[]> }).errors ?? {};
        const mapped: Record<string, string> = {};
        if (apiErrors.email?.[0]) mapped.email = apiErrors.email[0];
        if (apiErrors.password?.[0]) mapped.password = apiErrors.password[0];
        setErrors(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell eyebrow={t.auth.signIn.title} title={t.auth.signIn.title} subtitle={t.auth.signIn.subtitle}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {formError && <Alert tone="error">{formError}</Alert>}

        <Field label={t.auth.common.email} htmlFor="email" error={errors.email} required>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t.auth.common.emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            hasError={Boolean(errors.email)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
            required
          />
        </Field>

        <Field label={t.auth.common.password} htmlFor="password" error={errors.password} required>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            placeholder={t.auth.common.passwordPlaceholder}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hasError={Boolean(errors.password)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "password-error" : undefined}
            required
          />
        </Field>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="remember" className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-charcoal">
            <input
              id="remember"
              name="remember"
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-4 w-4 rounded border-hairline accent-ink"
            />
            {t.auth.common.remember}
          </label>
          <Link href="/forgot-password" className="text-[13px] font-medium text-charcoal underline-offset-4 hover:underline">
            {t.auth.common.forgotLink}
          </Link>
        </div>

        <Button type="submit" size="lg" disabled={submitting} className="mt-1 w-full">
          {submitting ? (
            <>
              <Spinner /> {t.auth.common.signingIn}
            </>
          ) : (
            t.auth.signIn.submit
          )}
        </Button>

        <p className="text-center text-[13px] text-charcoal/70">
          {t.auth.common.noAccount}{" "}
          <Link href="/sign-up" className="font-medium text-ink underline-offset-4 hover:underline">
            {t.nav.signUp}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
