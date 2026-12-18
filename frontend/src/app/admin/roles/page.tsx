"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { RoleWithPermissions } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export default function AdminRolesPage() {
  const { t } = useI18n();
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRoles(await adminApi.roles());
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // Fetch-on-mount; state updates happen inside the async loader.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.admin.roles.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.admin.roles.title}</h2>
      </div>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div>
            <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
              {t.common.retry}
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status">
          <Spinner />
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => (
            <article key={role.id} className="flex flex-col rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[17px] font-medium text-ink">{role.name}</h3>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted" dir="ltr">
                    {role.slug}
                  </p>
                </div>
                <Badge tone={role.isAdministrative ? "dark" : "outline"}>
                  {role.isAdministrative ? t.admin.roles.administrative : t.admin.roles.standard}
                </Badge>
              </div>
              <p className="mt-3 text-[13px] leading-6 text-charcoal/70">{role.description}</p>

              <div className="mt-5 border-t border-hairline pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.admin.roles.permissions}</p>
                {role.permissions.length === 0 ? (
                  <p className="mt-2 text-[12.5px] text-muted">{t.admin.roles.noPermissions}</p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {role.permissions.map((permission) => (
                      <li key={permission.slug}>
                        <span className="inline-flex rounded-full border border-hairline bg-soft px-2.5 py-1 text-[11px] text-charcoal" dir="ltr">
                          {permission.slug}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
