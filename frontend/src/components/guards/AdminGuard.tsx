"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useI18n();

  if (!user) return null;

  const allowed = user.permissions.includes("admin.dashboard.view");

  if (!allowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper px-5">
        <div className="w-full max-w-md rounded-2xl border border-hairline bg-paper p-8 text-center">
          <span className="eyebrow">403</span>
          <h1 className="mt-3 text-2xl font-medium tracking-tight text-ink">{t.admin.forbiddenTitle}</h1>
          <p className="mt-3 text-[14px] leading-6 text-charcoal/70">{t.admin.forbiddenBody}</p>
          <Button href="/dashboard" className="mt-6">
            {t.admin.backToDashboard}
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
