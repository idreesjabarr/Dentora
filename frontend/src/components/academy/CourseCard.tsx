import Link from "next/link";
import type { Course } from "@/lib/types";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { BookIcon } from "@/components/dashboard/icons";

export function CourseCard({ course, showStatus = false }: { course: Course; showStatus?: boolean }) {
  const { t } = useI18n();

  return (
    <Link
      href={`/academy/courses/${course.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-hairline bg-paper transition-colors hover:border-charcoal/25"
    >
      <div className="relative flex aspect-[16/9] items-center justify-center overflow-hidden border-b border-hairline bg-soft">
        {course.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.thumbnailUrl} alt={course.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hairline bg-paper text-charcoal">
            <BookIcon className="h-5 w-5" />
          </span>
        )}
        {showStatus && (
          <span className="absolute start-3 top-3">
            <Badge tone={course.status === "published" ? "dark" : "outline"}>
              {course.status === "published" ? t.academy.card.published : t.academy.card.draft}
            </Badge>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          {course.category && <Badge tone="outline">{course.category.name}</Badge>}
          <Badge>{t.academy.level[course.level]}</Badge>
        </div>
        <h3 className="mt-3 text-[15.5px] font-medium leading-snug text-ink">{course.title}</h3>
        {course.summary && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-charcoal/65">{course.summary}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[12px] text-muted">
          <span className="truncate">{course.instructor?.name ?? t.academy.card.instructor}</span>
          <span className="ltr-numeric">
            {course.lessonsCount ?? 0} {t.academy.card.lessons}
            {typeof course.enrollmentsCount === "number" ? ` · ${course.enrollmentsCount} ${t.academy.card.students}` : ""}
          </span>
        </div>
      </div>
    </Link>
  );
}
