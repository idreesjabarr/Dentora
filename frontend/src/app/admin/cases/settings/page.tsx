"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { caseAdminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseSettings } from "@/lib/types";

export default function AdminCaseSettingsPage() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<CaseSettings | null>(null);
  const [sections, setSections] = useState<string[]>([]);
  const [allowStudent, setAllowStudent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await caseAdminApi.settings();
      setSettings(result);
      setSections(result.defaultRequiredSections);
      setAllowStudent(result.allowStudentAuthoring);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await caseAdminApi.updateSettings({ allow_student_authoring: allowStudent, default_required_sections: sections });
      setSettings(result);
      setSections(result.defaultRequiredSections);
      setAllowStudent(result.allowStudentAuthoring);
      setMessage(t.cases.admin.savedSettings);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.settings}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.settingsSubtitle}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <form onSubmit={(event) => void save(event)} className="flex flex-col gap-5">
          <div>
            <label className="flex items-start gap-3 text-[13.5px] font-medium text-ink">
              <input type="checkbox" checked={allowStudent} onChange={(event) => setAllowStudent(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#8b6cf0]" />
              <span>
                {t.cases.admin.studentAuthoring}
                <span className="mt-1 block text-[12px] font-normal text-charcoal/65">{t.cases.admin.studentAuthoringHint}</span>
              </span>
            </label>
          </div>
          <fieldset>
            <legend className="text-[13.5px] font-medium text-ink">{t.cases.admin.defaultRequiredSections}</legend>
            <p className="mt-1 text-[12px] text-charcoal/65">{t.cases.admin.defaultRequiredSectionsHint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(settings?.availableSections ?? []).map((key) => {
                const checked = sections.includes(key);
                return (
                  <label key={key} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] ${checked ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal"}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setSections((list) => (checked ? list.filter((item) => item !== key) : [...list, key]))}
                      className="sr-only"
                    />
                    {t.cases.admin.sectionsList[key as keyof typeof t.cases.admin.sectionsList] ?? key}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div>
            <Button type="submit" size="sm" disabled={saving}>{saving ? <Spinner /> : null}{t.cases.admin.save}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
