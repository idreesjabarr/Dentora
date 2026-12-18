"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Spinner } from "@/components/ui/Spinner";

export function AuthGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  useEffect(() => {
    if (loading || user) return;
    const explicitLogout = window.sessionStorage.getItem("dentora_explicit_logout");
    if (explicitLogout) {
      window.sessionStorage.removeItem("dentora_explicit_logout");
      router.replace("/");
    } else {
      router.replace("/sign-in");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-paper text-charcoal" role="status">
        <Spinner className="h-5 w-5" />
        <span className="text-[13px] text-muted">{t.common.loading}</span>
      </div>
    );
  }

  return <>{children}</>;
}
