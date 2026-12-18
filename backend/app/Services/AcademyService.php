<?php

namespace App\Services;

use App\Models\Course;
use App\Models\CourseAnnouncement;
use App\Models\CourseEnrollment;
use App\Models\CourseLesson;
use App\Models\CourseSection;
use App\Models\LessonProgress;
use App\Models\Quiz;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class AcademyService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    // ----- Catalog -----

    public function listPublished(array $filters): LengthAwarePaginator
    {
        return Course::query()
            ->published()
            ->with(['category', 'instructor.profile'])
            ->withCount(['lessons', 'enrollments', 'sections'])
            ->when($filters['category'] ?? null, fn ($query, $slug) => $query->whereHas('category', fn ($q) => $q->where('slug', $slug)))
            ->when($filters['q'] ?? null, function ($query, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $query->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(summary) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(description) LIKE ?', [$like]);
                });
            })
            ->when(($filters['sort'] ?? null) === 'title', fn ($query) => $query->orderBy('title'), fn ($query) => $query->orderByDesc('published_at')->orderByDesc('id'))
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    public function findCourseBySlug(string $slug, ?User $user): Course
    {
        $course = Course::with(['category', 'instructor.profile', 'sections.lessons', 'announcements'])
            ->where('slug', $slug)
            ->firstOrFail();

        if (! $this->canView($user, $course)) {
            abort(404);
        }

        return $course;
    }

    public function canView(?User $user, Course $course): bool
    {
        if ($course->isPublished()) {
            return true;
        }

        if (! $user) {
            return false;
        }

        return $user->hasPermission('academy.courses.manage_all')
            || ($user->hasPermission('academy.courses.manage') && (int) $course->instructor_id === (int) $user->id);
    }

    public function canManageContent(User $user, Course $course): bool
    {
        return $user->hasPermission('academy.courses.manage_all')
            || ($user->hasPermission('academy.courses.manage') && (int) $course->instructor_id === (int) $user->id);
    }

    public function isEnrolled(User $user, Course $course): bool
    {
        return $course->enrollments()->where('user_id', $user->id)->exists();
    }

    public function progressFor(Course $course, User $user): array
    {
        $lessonIds = $course->lessons()->pluck('id')->all();
        $total = count($lessonIds);
        $completed = $total === 0 ? 0 : LessonProgress::where('user_id', $user->id)
            ->whereIn('lesson_id', $lessonIds)
            ->count();

        return [
            'completedLessons' => $completed,
            'totalLessons' => $total,
            'percent' => $total > 0 ? (int) round($completed / $total * 100) : 0,
        ];
    }

    // ----- Enrollment & progress -----

    public function enroll(User $user, string $slug): CourseEnrollment
    {
        $course = Course::where('slug', $slug)->firstOrFail();

        if (! $course->isPublished()) {
            throw new AccessDeniedHttpException('This course is not open for enrollment.');
        }

        return DB::transaction(function () use ($user, $course) {
            $enrollment = CourseEnrollment::firstOrCreate(
                ['course_id' => $course->id, 'user_id' => $user->id],
                ['status' => 'active', 'enrolled_at' => now()]
            );

            if ($enrollment->wasRecentlyCreated) {
                $this->audit->log('academy.enrolled', $course, 'Course enrollment created.', [
                    'course_id' => $course->id,
                ], $user->id);

                $this->notifications->send(
                    $user,
                    'enrollment',
                    'Course enrollment confirmed',
                    'You are now enrolled in "'.$course->title.'".',
                    '/academy/learn/'.$course->slug,
                    ['course' => $course->title, 'slug' => $course->slug]
                );
            }

            return $enrollment;
        });
    }

    public function myCourses(User $user): LengthAwarePaginator
    {
        return CourseEnrollment::query()
            ->with(['course.category', 'course.instructor.profile'])
            ->where('user_id', $user->id)
            ->whereHas('course')
            ->orderByDesc('enrolled_at')
            ->paginate(min((int) request()->query('per_page', 20), 50))
            ->withQueryString();
    }

    public function enrolledCourseFor(User $user, string $slug): array
    {
        $course = Course::with(['category', 'instructor.profile', 'sections.lessons', 'announcements'])
            ->where('slug', $slug)
            ->firstOrFail();

        if (! $this->canView($user, $course)) {
            abort(404);
        }

        $enrollment = CourseEnrollment::where('course_id', $course->id)->where('user_id', $user->id)->first();

        if (! $enrollment && ! $this->canManageContent($user, $course)) {
            throw new AccessDeniedHttpException('You must be enrolled in this course to view its lessons.');
        }

        return [$course, $enrollment, $this->progressFor($course, $user)];
    }

    public function lessonForUser(User $user, CourseLesson $lesson): array
    {
        $course = $lesson->course()->firstOrFail();

        if (! $this->canView($user, $course)) {
            abort(404);
        }

        $isManager = $this->canManageContent($user, $course);
        $enrolled = $isManager || $this->isEnrolled($user, $course);

        if (! $enrolled) {
            throw new AccessDeniedHttpException('Enroll in this course to open its lessons.');
        }

        $completed = LessonProgress::where('user_id', $user->id)->where('lesson_id', $lesson->id)->exists();

        return [$lesson, $completed, $this->progressFor($course, $user)];
    }

    public function setLessonComplete(User $user, CourseLesson $lesson, bool $completed): array
    {
        $course = $lesson->course()->firstOrFail();

        $enrollment = CourseEnrollment::where('course_id', $course->id)->where('user_id', $user->id)->first();

        if (! $enrollment) {
            if (! $this->canManageContent($user, $course)) {
                throw new AccessDeniedHttpException('You must be enrolled in this course to track progress.');
            }
        }

        DB::transaction(function () use ($user, $lesson, $course, $completed) {
            if ($completed) {
                LessonProgress::firstOrCreate(
                    ['user_id' => $user->id, 'lesson_id' => $lesson->id],
                    ['course_id' => $course->id, 'completed_at' => now()]
                );
            } else {
                LessonProgress::where('user_id', $user->id)->where('lesson_id', $lesson->id)->delete();
            }

            $this->syncEnrollmentCompletion($user, $course);
        });

        return $this->progressFor($course, $user);
    }

    private function syncEnrollmentCompletion(User $user, Course $course): void
    {
        $enrollment = CourseEnrollment::where('course_id', $course->id)->where('user_id', $user->id)->first();

        if (! $enrollment) {
            return;
        }

        $lessonIds = $course->lessons()->pluck('id')->all();
        $total = count($lessonIds);
        $completed = $total === 0 ? 0 : LessonProgress::where('user_id', $user->id)->whereIn('lesson_id', $lessonIds)->count();
        $done = $total > 0 && $completed >= $total;

        $enrollment->update([
            'status' => $done ? 'completed' : 'active',
            'completed_at' => $done ? ($enrollment->completed_at ?? now()) : null,
        ]);
    }

    // ----- Management -----

    public function manageCourses(User $user, array $filters): LengthAwarePaginator
    {
        $manageAll = $user->hasPermission('academy.courses.manage_all');

        if (! $manageAll && ! $user->hasPermission('academy.courses.manage')) {
            throw new AccessDeniedHttpException('You are not allowed to manage academy courses.');
        }

        return Course::query()
            ->with(['category', 'instructor.profile'])
            ->withCount(['lessons', 'enrollments', 'sections'])
            ->when(! $manageAll, fn ($query) => $query->where('instructor_id', $user->id))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['q'] ?? null, function ($query, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $query->whereRaw('LOWER(title) LIKE ?', [$like]);
            })
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function createCourse(User $user, array $data): Course
    {
        if (! $user->hasPermission('academy.courses.manage') && ! $user->hasPermission('academy.courses.manage_all')) {
            throw new AccessDeniedHttpException('You are not allowed to manage academy courses.');
        }

        $course = DB::transaction(function () use ($user, $data) {
            $course = Course::create([
                'instructor_id' => $user->id,
                'category_id' => $data['category_id'] ?? null,
                'title' => $data['title'],
                'slug' => $this->uniqueSlug($data['title']),
                'summary' => $data['summary'] ?? null,
                'description' => $data['description'] ?? null,
                'level' => $data['level'] ?? 'beginner',
                'status' => Course::STATUS_DRAFT,
            ]);

            $this->audit->log('academy.course_created', $course, 'Course created.', [
                'title' => $course->title,
            ], $user->id);

            return $course;
        });

        return $course->fresh(['category', 'instructor.profile']);
    }

    public function updateCourse(User $user, Course $course, array $data): Course
    {
        Gate::forUser($user)->authorize('update', $course);

        $course->fill([
            'title' => $data['title'] ?? $course->title,
            'summary' => array_key_exists('summary', $data) ? $data['summary'] : $course->summary,
            'description' => array_key_exists('description', $data) ? $data['description'] : $course->description,
            'level' => $data['level'] ?? $course->level,
            'category_id' => array_key_exists('category_id', $data) ? $data['category_id'] : $course->category_id,
        ]);

        if ($user->hasPermission('academy.courses.manage_all') && array_key_exists('instructor_id', $data)) {
            $course->instructor_id = $data['instructor_id'];
        }

        $course->save();

        $this->audit->log('academy.course_updated', $course, 'Course updated.', ['course_id' => $course->id], $user->id);

        return $course->fresh(['category', 'instructor.profile', 'sections.lessons']);
    }

    public function deleteCourse(User $user, Course $course): void
    {
        Gate::forUser($user)->authorize('delete', $course);

        $lessonFiles = $course->lessons()->get(['image_path', 'resource_path'])->all();

        DB::transaction(function () use ($user, $course) {
            $this->audit->log('academy.course_deleted', $course, 'Course deleted.', ['title' => $course->title], $user->id);
            $course->delete();
        });

        if ($course->thumbnail_path) {
            Storage::disk((string) config('filesystems.media_disk', 'public'))->delete($course->thumbnail_path);
        }
        foreach ($lessonFiles as $lesson) {
            if ($lesson->image_path) {
                Storage::disk((string) config('filesystems.media_disk', 'public'))->delete($lesson->image_path);
            }
            if ($lesson->resource_path) {
                Storage::disk((string) config('filesystems.resources_disk', 'local'))->delete($lesson->resource_path);
            }
        }
    }

    public function publishCourse(User $user, Course $course): Course
    {
        Gate::forUser($user)->authorize('update', $course);

        if (! $course->lessons()->exists()) {
            throw ValidationException::withMessages(['status' => ['Add at least one lesson before publishing this course.']]);
        }

        $course->update([
            'status' => Course::STATUS_PUBLISHED,
            'published_at' => $course->published_at ?? now(),
        ]);

        $this->audit->log('academy.course_published', $course, 'Course published.', ['course_id' => $course->id], $user->id);

        return $course->fresh();
    }

    public function unpublishCourse(User $user, Course $course): Course
    {
        Gate::forUser($user)->authorize('update', $course);

        $course->update(['status' => Course::STATUS_DRAFT]);

        $this->audit->log('academy.course_unpublished', $course, 'Course moved to draft.', ['course_id' => $course->id], $user->id);

        return $course->fresh();
    }

    public function uploadThumbnail(User $user, Course $course, UploadedFile $file): Course
    {
        Gate::forUser($user)->authorize('update', $course);

        $disk = (string) config('filesystems.media_disk', 'public');
        $previous = $course->thumbnail_path;
        $path = $file->store('courses/thumbnails', $disk);

        $course->update(['thumbnail_path' => $path]);

        if ($previous && $previous !== $path) {
            Storage::disk($disk)->delete($previous);
        }

        $this->audit->log('academy.course_thumbnail_updated', $course, 'Course thumbnail updated.', [], $user->id);

        return $course->fresh(['category', 'instructor.profile']);
    }

    public function createSection(User $user, Course $course, array $data): CourseSection
    {
        Gate::forUser($user)->authorize('manageContent', $course);

        $position = $data['position'] ?? ((int) $course->sections()->max('position') + 1);

        $section = $course->sections()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'position' => $position,
        ]);

        $this->audit->log('academy.section_created', $section, 'Course section created.', ['course_id' => $course->id], $user->id);

        return $section;
    }

    public function updateSection(User $user, CourseSection $section, array $data): CourseSection
    {
        Gate::forUser($user)->authorize('manageContent', $section->course);

        $section->fill([
            'title' => $data['title'] ?? $section->title,
            'description' => array_key_exists('description', $data) ? $data['description'] : $section->description,
            'position' => $data['position'] ?? $section->position,
        ]);
        $section->save();

        return $section->fresh(['lessons']);
    }

    public function deleteSection(User $user, CourseSection $section): void
    {
        Gate::forUser($user)->authorize('manageContent', $section->course);

        $files = $section->lessons()->get(['image_path', 'resource_path'])->all();
        $course = $section->course;

        $section->delete();
        $this->cleanupLessonFiles($files);

        $this->audit->log('academy.section_deleted', $course, 'Course section deleted.', ['section_id' => $section->id], $user->id);
    }

    public function createLesson(User $user, CourseSection $section, array $data, ?UploadedFile $image = null, ?UploadedFile $resource = null): CourseLesson
    {
        $course = $section->course;
        Gate::forUser($user)->authorize('manageContent', $course);

        $contentType = $data['content_type'] ?? 'text';
        $this->validateLessonContent($contentType, $data, $image, $resource, null);

        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $resourceDisk = (string) config('filesystems.resources_disk', 'local');

        $imagePath = $image ? $image->store('lessons/images', $mediaDisk) : null;
        $resourcePath = $resource ? $resource->store('lessons/resources', $resourceDisk) : null;

        $lesson = $course->lessons()->create([
            'section_id' => $section->id,
            'title' => $data['title'],
            'content_type' => $contentType,
            'body' => $data['body'] ?? null,
            'image_path' => $imagePath,
            'video_url' => $data['video_url'] ?? null,
            'resource_path' => $resourcePath,
            'resource_name' => $resource ? $this->cleanFileName($resource->getClientOriginalName()) : ($data['resource_name'] ?? null),
            'duration_minutes' => $data['duration_minutes'] ?? null,
            'position' => $data['position'] ?? ((int) $course->lessons()->max('position') + 1),
        ]);

        $this->audit->log('academy.lesson_created', $lesson, 'Lesson created.', ['course_id' => $course->id], $user->id);

        return $lesson;
    }

    public function updateLesson(User $user, CourseLesson $lesson, array $data): CourseLesson
    {
        Gate::forUser($user)->authorize('manageContent', $lesson->course);

        $contentType = $data['content_type'] ?? $lesson->content_type;
        $this->validateLessonContent($contentType, $data, null, null, $lesson);

        $lesson->fill([
            'title' => $data['title'] ?? $lesson->title,
            'content_type' => $contentType,
            'body' => array_key_exists('body', $data) ? $data['body'] : $lesson->body,
            'video_url' => array_key_exists('video_url', $data) ? $data['video_url'] : $lesson->video_url,
            'resource_name' => array_key_exists('resource_name', $data) ? $data['resource_name'] : $lesson->resource_name,
            'duration_minutes' => array_key_exists('duration_minutes', $data) ? $data['duration_minutes'] : $lesson->duration_minutes,
            'position' => $data['position'] ?? $lesson->position,
        ]);

        if (isset($data['section_id']) && (int) $data['section_id'] !== (int) $lesson->section_id) {
            $section = $lesson->course->sections()->whereKey($data['section_id'])->first();
            if (! $section) {
                throw ValidationException::withMessages(['section_id' => ['The selected section does not belong to this course.']]);
            }
            $lesson->section_id = $section->id;
        }

        $lesson->save();

        $this->audit->log('academy.lesson_updated', $lesson, 'Lesson updated.', ['course_id' => $lesson->course_id], $user->id);

        return $lesson->fresh();
    }

    public function uploadLessonImage(User $user, CourseLesson $lesson, UploadedFile $file): CourseLesson
    {
        Gate::forUser($user)->authorize('manageContent', $lesson->course);

        $disk = (string) config('filesystems.media_disk', 'public');
        $previous = $lesson->image_path;
        $path = $file->store('lessons/images', $disk);

        $lesson->update(['image_path' => $path]);

        if ($previous && $previous !== $path) {
            Storage::disk($disk)->delete($previous);
        }

        return $lesson->fresh();
    }

    public function uploadLessonResource(User $user, CourseLesson $lesson, UploadedFile $file): CourseLesson
    {
        Gate::forUser($user)->authorize('manageContent', $lesson->course);

        $disk = (string) config('filesystems.resources_disk', 'local');
        $previous = $lesson->resource_path;
        $path = $file->store('lessons/resources', $disk);

        $lesson->update([
            'resource_path' => $path,
            'resource_name' => $this->cleanFileName($file->getClientOriginalName()),
        ]);

        if ($previous && $previous !== $path) {
            Storage::disk($disk)->delete($previous);
        }

        return $lesson->fresh();
    }

    public function deleteLesson(User $user, CourseLesson $lesson): void
    {
        $course = $lesson->course;
        Gate::forUser($user)->authorize('manageContent', $course);

        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $resourceDisk = (string) config('filesystems.resources_disk', 'local');
        $image = $lesson->image_path;
        $resource = $lesson->resource_path;

        $lesson->delete();

        if ($image) {
            Storage::disk($mediaDisk)->delete($image);
        }
        if ($resource) {
            Storage::disk($resourceDisk)->delete($resource);
        }

        $this->audit->log('academy.lesson_deleted', $course, 'Lesson deleted.', ['lesson_id' => $lesson->id], $user->id);
    }

    public function announce(User $user, Course $course, string $title, string $body): CourseAnnouncement
    {
        Gate::forUser($user)->authorize('update', $course);

        $announcement = $course->announcements()->create([
            'author_id' => $user->id,
            'title' => $title,
            'body' => $body,
        ]);

        $course->enrollments()->with('user')->get()->each(function (CourseEnrollment $enrollment) use ($course, $announcement) {
            if ($enrollment->user) {
                $this->notifications->send(
                    $enrollment->user,
                    'announcement',
                    'New announcement: '.$announcement->title,
                    $announcement->body,
                    '/academy/learn/'.$course->slug,
                    ['course' => $course->title, 'title' => $announcement->title, 'slug' => $course->slug]
                );
            }
        });

        $this->audit->log('academy.announcement_created', $course, 'Course announcement posted.', ['title' => $title], $user->id);

        return $announcement;
    }

    public function announceForTeacher(User $user, Course $course, string $title, string $body): CourseAnnouncement
    {
        return $this->announce($user, $course, $title, $body);
    }

    public function instructorStats(User $user): array
    {
        $manageAll = $user->hasPermission('academy.courses.manage_all');
        $courseQuery = Course::query()->when(! $manageAll, fn ($query) => $query->where('instructor_id', $user->id));

        $courseIds = (clone $courseQuery)->pluck('id')->all();

        $quizQuery = Quiz::query()->when(! $manageAll, fn ($query) => $query->where('creator_id', $user->id));

        return [
            'courses' => (clone $courseQuery)->count(),
            'publishedCourses' => (clone $courseQuery)->where('status', Course::STATUS_PUBLISHED)->count(),
            'draftCourses' => (clone $courseQuery)->where('status', Course::STATUS_DRAFT)->count(),
            'lessons' => CourseLesson::whereIn('course_id', $courseIds === [] ? [0] : $courseIds)->count(),
            'students' => CourseEnrollment::whereIn('course_id', $courseIds === [] ? [0] : $courseIds)->distinct('user_id')->count('user_id'),
            'enrollments' => CourseEnrollment::whereIn('course_id', $courseIds === [] ? [0] : $courseIds)->count(),
            'completedEnrollments' => CourseEnrollment::whereIn('course_id', $courseIds === [] ? [0] : $courseIds)->where('status', 'completed')->count(),
            'quizzes' => (clone $quizQuery)->count(),
            'publishedQuizzes' => (clone $quizQuery)->where('status', Quiz::STATUS_PUBLISHED)->count(),
        ];
    }

    // ----- Helpers -----

    private function validateLessonContent(string $type, array $data, ?UploadedFile $image, ?UploadedFile $resource, ?CourseLesson $existing): void
    {
        if (! in_array($type, CourseLesson::TYPES, true)) {
            throw ValidationException::withMessages(['content_type' => ['Unsupported lesson content type.']]);
        }

        if ($type === 'text' && trim((string) ($data['body'] ?? $existing?->body ?? '')) === '') {
            throw ValidationException::withMessages(['body' => ['Text lessons require body content.']]);
        }

        if ($type === 'image' && ! $image && ! $existing?->image_path) {
            throw ValidationException::withMessages(['image' => ['Image lessons require an uploaded image.']]);
        }

        if ($type === 'video') {
            $url = (string) ($data['video_url'] ?? $existing?->video_url ?? '');
            if ($url === '' || ! preg_match('#^https?://#i', $url)) {
                throw ValidationException::withMessages(['video_url' => ['Video lessons require a valid http(s) video link.']]);
            }
        }

        if ($type === 'resource' && ! $resource && ! $existing?->resource_path) {
            throw ValidationException::withMessages(['resource' => ['Resource lessons require an uploaded file.']]);
        }
    }

    private function cleanupLessonFiles(array $lessons): void
    {
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $resourceDisk = (string) config('filesystems.resources_disk', 'local');

        foreach ($lessons as $lesson) {
            if ($lesson->image_path) {
                Storage::disk($mediaDisk)->delete($lesson->image_path);
            }
            if ($lesson->resource_path) {
                Storage::disk($resourceDisk)->delete($lesson->resource_path);
            }
        }
    }

    private function uniqueSlug(string $title): string
    {
        $base = Str::slug($title);
        if ($base === '') {
            $base = 'course';
        }
        $base = substr($base, 0, 120);
        $slug = $base;
        $i = 1;

        while (Course::where('slug', $slug)->exists()) {
            $i++;
            $slug = $base.'-'.$i;
        }

        return $slug;
    }

    private function cleanFileName(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = preg_replace('/[^\p{L}\p{N}._ -]/u', '', $name) ?? 'resource';

        return mb_substr(trim($name) ?: 'resource', 0, 150);
    }
}
