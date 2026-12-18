"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { academyApi, academyManageApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, CourseDetail, LessonItem } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";

function AddLessonForm({ sectionId, onCreated }: { sectionId: number; onCreated: () => Promise<void> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [contentType, setContentType] = useState("text");
  const [body, setBody] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [duration, setDuration] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [resource, setResource] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError(t.auth.signUp.validationRequired);
      return;
    }
    setBusy(true);
    try {
      await academyManageApi.createLesson(
        sectionId,
        {
          title: title.trim(),
          content_type: contentType,
          body: body.trim() || null,
          video_url: videoUrl.trim() || null,
          duration_minutes: duration ? Number(duration) : null,
        },
        image,
        resource,
      );
      setTitle("");
      setBody("");
      setVideoUrl("");
      setDuration("");
      setImage(null);
      setResource(null);
      setOpen(false);
      await onCreated();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        + {t.academy.manage.addLesson}
      </Button>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3 flex flex-col gap-3 rounded-xl border border-hairline bg-soft/50 p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.academy.manage.lessonTitle} htmlFor={`lesson-title-${sectionId}`} required>
          <Input id={`lesson-title-${sectionId}`} value={title} onChange={(event) => setTitle(event.target.value)} required />
        </Field>
        <Field label={t.academy.manage.contentType} htmlFor={`lesson-type-${sectionId}`}>
          <Select id={`lesson-type-${sectionId}`} value={contentType} onChange={(event) => setContentType(event.target.value as LessonItem["contentType"])}>
            <option value="text">{t.academy.manage.typeText}</option>
            <option value="image">{t.academy.manage.typeImage}</option>
            <option value="video">{t.academy.manage.typeVideo}</option>
            <option value="resource">{t.academy.manage.typeResource}</option>
          </Select>
        </Field>
      </div>
      <Field label={t.academy.manage.body} htmlFor={`lesson-body-${sectionId}`} required={contentType === "text"}>
        <Textarea id={`lesson-body-${sectionId}`} value={body} onChange={(event) => setBody(event.target.value)} placeholder={t.academy.manage.bodyPlaceholder} />
      </Field>
      {contentType === "video" && (
        <Field label={t.academy.manage.videoUrl} htmlFor={`lesson-video-${sectionId}`} required>
          <Input id={`lesson-video-${sectionId}`} value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder={t.academy.manage.videoUrlPlaceholder} dir="ltr" />
        </Field>
      )}
      {contentType === "image" && (
        <Field label={t.academy.manage.lessonImage} htmlFor={`lesson-image-${sectionId}`} required>
          <input id={`lesson-image-${sectionId}`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImage(event.target.files?.[0] ?? null)} className="text-[12.5px]" />
        </Field>
      )}
      {contentType === "resource" && (
        <Field label={t.academy.manage.lessonResource} htmlFor={`lesson-resource-${sectionId}`} required>
          <input id={`lesson-resource-${sectionId}`} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.jpg,.jpeg,.png,.webp" onChange={(event) => setResource(event.target.files?.[0] ?? null)} className="text-[12.5px]" />
        </Field>
      )}
      <Field label={t.academy.manage.durationMinutes} htmlFor={`lesson-duration-${sectionId}`} optionalLabel={t.common.optional}>
        <Input id={`lesson-duration-${sectionId}`} type="number" min={1} max={600} value={duration} onChange={(event) => setDuration(event.target.value)} className="max-w-40" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? <Spinner /> : null}{t.academy.manage.addLesson}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>{t.common.cancel}</Button>
      </div>
    </form>
  );
}

function LessonRow({ lesson, onChanged }: { lesson: LessonItem; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(lesson.title);
  const [contentType, setContentType] = useState(lesson.contentType);
  const [body, setBody] = useState(lesson.body ?? "");
  const [videoUrl, setVideoUrl] = useState(lesson.videoUrl ?? "");
  const [duration, setDuration] = useState(lesson.durationMinutes ? String(lesson.durationMinutes) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await academyManageApi.updateLesson(lesson.id, {
        title: title.trim(),
        content_type: contentType,
        body: body.trim() || null,
        video_url: contentType === "video" ? videoUrl.trim() || null : null,
        duration_minutes: duration ? Number(duration) : null,
      });
      setEditing(false);
      await onChanged();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function upload(kind: "image" | "resource", file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === "image") await academyManageApi.uploadLessonImage(lesson.id, file);
      else await academyManageApi.uploadLessonResource(lesson.id, file);
      await onChanged();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t.common.deleteConfirmBody)) return;
    setBusy(true);
    setError(null);
    try {
      await academyManageApi.deleteLesson(lesson.id);
      await onChanged();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="px-4 py-3">
      {error && <Alert tone="error" className="mb-2">{error}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge tone="outline">{lesson.contentType}</Badge>
          <span className="truncate text-[13px] text-charcoal">{lesson.title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing((value) => !value)} disabled={busy}>{t.common.edit}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => void remove()} disabled={busy} className="text-charcoal/70">{t.common.delete}</Button>
        </div>
      </div>
      {editing && (
        <form onSubmit={(event) => void save(event)} className="mt-3 flex flex-col gap-3 rounded-xl border border-hairline bg-soft/40 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.academy.manage.lessonTitle} htmlFor={`edit-title-${lesson.id}`}>
              <Input id={`edit-title-${lesson.id}`} value={title} onChange={(event) => setTitle(event.target.value)} />
            </Field>
            <Field label={t.academy.manage.contentType} htmlFor={`edit-type-${lesson.id}`}>
              <Select id={`edit-type-${lesson.id}`} value={contentType} onChange={(event) => setContentType(event.target.value as LessonItem["contentType"])}>
                <option value="text">{t.academy.manage.typeText}</option>
                <option value="image">{t.academy.manage.typeImage}</option>
                <option value="video">{t.academy.manage.typeVideo}</option>
                <option value="resource">{t.academy.manage.typeResource}</option>
              </Select>
            </Field>
          </div>
          <Field label={t.academy.manage.body} htmlFor={`edit-body-${lesson.id}`}>
            <Textarea id={`edit-body-${lesson.id}`} value={body} onChange={(event) => setBody(event.target.value)} />
          </Field>
          {contentType === "video" && (
            <Field label={t.academy.manage.videoUrl} htmlFor={`edit-video-${lesson.id}`}>
              <Input id={`edit-video-${lesson.id}`} value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} dir="ltr" />
            </Field>
          )}
          <Field label={t.academy.manage.durationMinutes} htmlFor={`edit-duration-${lesson.id}`} optionalLabel={t.common.optional}>
            <Input id={`edit-duration-${lesson.id}`} type="number" value={duration} onChange={(event) => setDuration(event.target.value)} className="max-w-40" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[12px] text-charcoal">
              {t.academy.manage.lessonImage}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload("image", event.target.files?.[0] ?? null)} className="text-[12px]" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-charcoal">
              {t.academy.manage.lessonResource}
              <input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.txt,.jpg,.jpeg,.png,.webp" onChange={(event) => void upload("resource", event.target.files?.[0] ?? null)} className="text-[12px]" />
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>{busy ? <Spinner /> : null}{t.academy.manage.saveLesson}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>{t.common.cancel}</Button>
          </div>
        </form>
      )}
    </li>
  );
}

export default function AcademyCourseEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const { t } = useI18n();
  const router = useRouter();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [level, setLevel] = useState("beginner");
  const [sectionTitle, setSectionTitle] = useState("");
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await academyManageApi.get(courseId);
      setCourse(detail);
      setTitle(detail.title);
      setSummary(detail.summary ?? "");
      setDescription(detail.description ?? "");
      setCategoryId(detail.category ? String(detail.category.id) : "");
      setLevel(detail.level);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [courseId, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    academyApi.categories().then(setCategories).catch(() => undefined);
  }, []);

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("details");
    setMessage(null);
    setError(null);
    try {
      await academyManageApi.update(courseId, {
        title: title.trim(),
        summary: summary.trim() || null,
        description: description.trim() || null,
        category_id: categoryId ? Number(categoryId) : null,
        level,
      });
      setMessage(t.academy.manage.draftSaved);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function togglePublish() {
    if (!course) return;
    setBusy("publish");
    setMessage(null);
    setError(null);
    try {
      if (course.status === "published") await academyManageApi.unpublish(course.id);
      else await academyManageApi.publish(course.id);
      setMessage(course.status === "published" ? t.academy.manage.unpublished : t.academy.manage.published);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function uploadThumbnail(file: File | null) {
    if (!file) return;
    setBusy("thumb");
    setError(null);
    try {
      await academyManageApi.uploadThumbnail(courseId, file);
      setMessage(t.academy.manage.thumbnailUpdated);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function addSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sectionTitle.trim()) return;
    setBusy("section");
    setMessage(null);
    setError(null);
    try {
      await academyManageApi.createSection(courseId, { title: sectionTitle.trim() });
      setSectionTitle("");
      setMessage(t.academy.manage.sectionCreated);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeSection(sectionId: number) {
    if (!window.confirm(t.common.deleteConfirmBody)) return;
    setBusy(`section-${sectionId}`);
    setError(null);
    try {
      await academyManageApi.deleteSection(sectionId);
      setMessage(t.academy.manage.sectionDeleted);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function postAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!announcementTitle.trim() || !announcementBody.trim()) return;
    setBusy("announce");
    setMessage(null);
    setError(null);
    try {
      await academyManageApi.announce(courseId, { title: announcementTitle.trim(), body: announcementBody.trim() });
      setAnnouncementTitle("");
      setAnnouncementBody("");
      setMessage(t.academy.manage.announcementSent);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeCourse() {
    setBusy("delete");
    try {
      await academyManageApi.remove(courseId);
      router.push("/academy/manage");
    } catch (err) {
      setError(describeApiError(err, t));
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  if (loading && !course) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error && !course) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error}</Alert>
        <div><Button href="/academy/manage" size="sm" variant="secondary">{t.academy.manage.title}</Button></div>
      </div>
    );
  }

  if (!course) return null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.academy.manage.editCourse}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{course.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={course.status === "published" ? "dark" : "outline"}>
            {course.status === "published" ? t.academy.card.published : t.academy.card.draft}
          </Badge>
          <Button type="button" size="sm" variant="secondary" onClick={() => void togglePublish()} disabled={busy === "publish"}>
            {busy === "publish" ? <Spinner /> : null}
            {course.status === "published" ? t.academy.manage.unpublish : t.academy.manage.publish}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-charcoal/70">{t.academy.manage.deleteCourse}</Button>
        </div>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <p className="eyebrow">{t.academy.manage.editDetails}</p>
        <form onSubmit={(event) => void saveDetails(event)} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.common.title} htmlFor="edit-course-title" required>
              <Input id="edit-course-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </Field>
            <Field label={t.common.category} htmlFor="edit-course-category" optionalLabel={t.common.optional}>
              <Select id="edit-course-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">{t.community.feed.noCategory}</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.common.level} htmlFor="edit-course-level">
              <Select id="edit-course-level" value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="beginner">{t.academy.level.beginner}</option>
                <option value="intermediate">{t.academy.level.intermediate}</option>
                <option value="advanced">{t.academy.level.advanced}</option>
              </Select>
            </Field>
            <Field label={t.academy.detail.overview} htmlFor="edit-course-summary" optionalLabel={t.common.optional}>
              <Input id="edit-course-summary" value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={300} />
            </Field>
          </div>
          <Field label={t.academy.manage.body} htmlFor="edit-course-description" optionalLabel={t.common.optional}>
            <Textarea id="edit-course-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy === "details"}>{busy === "details" ? <Spinner /> : null}{t.common.save}</Button>
          </div>
        </form>

        <div className="mt-6 grid gap-4 border-t border-hairline pt-5 sm:grid-cols-2 sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-hairline bg-soft text-[11px] text-muted">
              {course.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={course.thumbnailUrl} alt={course.title} className="h-full w-full object-cover" />
              ) : (
                course.level
              )}
            </div>
            <label className="flex flex-col gap-1 text-[12px] text-charcoal">
              {t.academy.manage.thumbnail}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadThumbnail(event.target.files?.[0] ?? null)} className="text-[12px]" disabled={busy === "thumb"} />
            </label>
          </div>
        </div>
      </Card>

      <Card>
        <p className="eyebrow">{t.academy.manage.sections}</p>
        {course.sections.length === 0 ? (
          <p className="mt-3 text-[13px] text-muted">{t.academy.detail.emptyCurriculum}</p>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {course.sections.map((section) => (
              <div key={section.id} className="rounded-xl border border-hairline">
                <div className="flex items-center justify-between gap-3 border-b border-hairline bg-soft/60 px-4 py-3">
                  <p className="text-[13.5px] font-medium text-ink">{section.title}</p>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void removeSection(section.id)} disabled={busy === `section-${section.id}`} className="text-charcoal/70">
                    {busy === `section-${section.id}` ? <Spinner /> : null}
                    {t.academy.manage.deleteSection}
                  </Button>
                </div>
                {section.lessons.length > 0 ? (
                  <ul className="divide-y divide-hairline">
                    {section.lessons.map((lesson) => (
                      <LessonRow key={lesson.id} lesson={lesson} onChanged={load} />
                    ))}
                  </ul>
                ) : (
                  <p className="px-4 py-3 text-[12.5px] text-muted">{t.academy.detail.emptyCurriculum}</p>
                )}
                <div className="border-t border-hairline px-4 py-3">
                  <AddLessonForm sectionId={section.id} onCreated={load} />
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={(event) => void addSection(event)} className="mt-5 flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row sm:items-end">
          <Field label={t.academy.manage.sectionTitle} htmlFor="new-section-title" className="flex-1">
            <Input id="new-section-title" value={sectionTitle} onChange={(event) => setSectionTitle(event.target.value)} />
          </Field>
          <Button type="submit" size="sm" variant="secondary" disabled={busy === "section" || !sectionTitle.trim()}>
            {busy === "section" ? <Spinner /> : null}
            {t.academy.manage.addSection}
          </Button>
        </form>
      </Card>

      <Card>
        <p className="eyebrow">{t.academy.detail.announcements}</p>
        {course.announcements.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {course.announcements.map((item) => (
              <li key={item.id} className="rounded-lg border border-hairline bg-soft/40 px-3 py-2">
                <p className="text-[13px] font-medium text-ink">{item.title}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] text-charcoal/70">{item.body}</p>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(event) => void postAnnouncement(event)} className="mt-4 flex flex-col gap-3 border-t border-hairline pt-4">
          <Field label={t.academy.manage.announcementTitle} htmlFor="announcement-title">
            <Input id="announcement-title" value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} />
          </Field>
          <Field label={t.academy.manage.announcementBody} htmlFor="announcement-body">
            <Textarea id="announcement-body" value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy === "announce" || !announcementTitle.trim() || !announcementBody.trim()}>
              {busy === "announce" ? <Spinner /> : null}
              {t.academy.manage.postAnnouncement}
            </Button>
          </div>
        </form>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        title={t.common.deleteConfirmTitle}
        body={t.common.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removeCourse()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
