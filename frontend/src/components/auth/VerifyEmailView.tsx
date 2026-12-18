"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { AuthShell } from "./AuthShell";

type Status = "verifying" | "success" | "error";

export function VerifyEmailView({
  id,
  hash,
  expires,
  signature,
}: {
  id: string;
  hash: string;
  expires: string;
  signature: string;
}) {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [status, setStatus] = useState<Status>(id && hash && expires && signature ? "verifying" : "error");
  const [message, setMessage] = useState<string | null>(id && hash && expires && signature ? null : t.auth.verify.missingParams);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!id || !hash || !expires || !signature) return;

    authApi
      .verifyEmail(id, hash, { expires, signature })
      .then(() => {
        setStatus("success");
        void refresh();
      })
      .catch(() => {
        setStatus("error");
        setMessage(t.auth.verify.errorBody);
      });
  }, [id, hash, expires, signature, refresh, t]);

  async function resend() {
    setResending(true);
    setResendMessage(null);
    try {
      await authApi.resendVerification();
      setResendMessage(t.auth.verify.resendSuccess);
    } catch (error) {
      setResendMessage(describeApiError(error, t));
    } finally {
      setResending(false);
    }
  }

  const title = status === "success" ? t.auth.verify.successTitle : status === "error" ? t.auth.verify.errorTitle : t.auth.verify.title;

  return (
    <AuthShell eyebrow={t.auth.verify.title} title={title}>
      {status === "verifying" && (
        <div className="flex items-center gap-3 rounded-xl border border-hairline bg-soft px-4 py-5 text-sm text-charcoal" role="status">
          <Spinner className="text-charcoal" />
          {t.auth.verify.verifying}
        </div>
      )}

      {status === "success" && (
        <div className="flex flex-col gap-5">
          <Alert tone="success">{t.auth.verify.successBody}</Alert>
          <Button href="/dashboard" size="lg" className="w-full">
            {t.auth.verify.goDashboard}
          </Button>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col gap-5">
          <Alert tone="error">{message ?? t.auth.verify.errorBody}</Alert>
          <Button href="/sign-in" size="lg" className="w-full">
            {t.auth.verify.goSignIn}
          </Button>
          <div className="rounded-xl border border-hairline p-4">
            <p className="text-[13px] font-medium text-ink">{t.auth.verify.resendTitle}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t.auth.verify.resendBody}</p>
            {user ? (
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={resend} disabled={resending}>
                {resending ? <Spinner /> : null}
                {t.auth.verify.resend}
              </Button>
            ) : (
              <Link href="/sign-in" className="mt-3 inline-flex text-[13px] font-medium text-ink underline-offset-4 hover:underline">
                {t.auth.verify.resendSignIn}
              </Link>
            )}
            {resendMessage && <p className="mt-2 text-[12px] text-charcoal">{resendMessage}</p>}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
