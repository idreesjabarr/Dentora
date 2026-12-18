<?php

namespace App\Http\Controllers\Api\V1\Academy;

use App\Http\Controllers\Controller;
use App\Http\Requests\Academy\StoreAnnouncementRequest;
use App\Http\Requests\Academy\StoreCourseRequest;
use App\Http\Requests\Academy\StoreLessonRequest;
use App\Http\Requests\Academy\StoreSectionRequest;
use App\Http\Requests\Academy\UpdateCourseRequest;
use App\Http\Requests\Academy\UpdateLessonRequest;
use App\Http\Requests\Academy\UpdateSectionRequest;
use App\Http\Requests\Academy\UploadImageRequest;
use App\Http\Requests\Academy\UploadResourceRequest;
use App\Http\Resources\CourseDetailResource;
use App\Http\Resources\CourseResource;
use App\Models\Course;
use App\Models\CourseLesson;
use App\Models\CourseSection;
use App\Services\AcademyService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class AcademyManageController extends Controller
{
    public function __construct(private readonly AcademyService $academy) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'string', 'in:draft,published'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->academy->manageCourses($request->user(), $filters);

        return ApiResponse::success(
            CourseResource::collection($paginator->items()),
            null,
            200,
            [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ]
        );
    }

    public function store(StoreCourseRequest $request): JsonResponse
    {
        $course = $this->academy->createCourse($request->user(), $request->validated());

        return ApiResponse::success(new CourseDetailResource($course->load(['category', 'instructor.profile', 'sections.lessons', 'announcements'])), 'Course created as draft.', 201);
    }

    public function show(Request $request, Course $course): JsonResponse
    {
        Gate::forUser($request->user())->authorize('update', $course);
        $course->load(['category', 'instructor.profile', 'sections.lessons', 'announcements']);

        return ApiResponse::success(new CourseDetailResource($course));
    }

    public function update(UpdateCourseRequest $request, Course $course): JsonResponse
    {
        $updated = $this->academy->updateCourse($request->user(), $course, $request->validated());

        return ApiResponse::success(new CourseDetailResource($updated), 'Course updated.');
    }

    public function destroy(Request $request, Course $course): JsonResponse
    {
        $this->academy->deleteCourse($request->user(), $course);

        return ApiResponse::success(null, 'Course deleted.');
    }

    public function publish(Request $request, Course $course): JsonResponse
    {
        $updated = $this->academy->publishCourse($request->user(), $course);

        return ApiResponse::success(new CourseResource($updated->load(['category', 'instructor.profile'])->loadCount(['lessons', 'enrollments', 'sections'])), 'Course published.');
    }

    public function unpublish(Request $request, Course $course): JsonResponse
    {
        $updated = $this->academy->unpublishCourse($request->user(), $course);

        return ApiResponse::success(new CourseResource($updated->load(['category', 'instructor.profile'])->loadCount(['lessons', 'enrollments', 'sections'])), 'Course moved to draft.');
    }

    public function uploadThumbnail(UploadImageRequest $request, Course $course): JsonResponse
    {
        $updated = $this->academy->uploadThumbnail($request->user(), $course, $request->file('image'));

        return ApiResponse::success(new CourseResource($updated->loadCount(['lessons', 'enrollments', 'sections'])), 'Thumbnail updated.');
    }

    public function storeSection(StoreSectionRequest $request, Course $course): JsonResponse
    {
        $section = $this->academy->createSection($request->user(), $course, $request->validated());

        return ApiResponse::success([
            'id' => $section->id,
            'title' => $section->title,
            'description' => $section->description,
            'position' => $section->position,
            'lessons' => [],
        ], 'Section created.', 201);
    }

    public function updateSection(UpdateSectionRequest $request, CourseSection $section): JsonResponse
    {
        $updated = $this->academy->updateSection($request->user(), $section, $request->validated());

        return ApiResponse::success([
            'id' => $updated->id,
            'title' => $updated->title,
            'description' => $updated->description,
            'position' => $updated->position,
            'lessons' => $updated->lessons->map(fn (CourseLesson $lesson) => [
                'id' => $lesson->id,
                'title' => $lesson->title,
                'contentType' => $lesson->content_type,
                'position' => $lesson->position,
            ])->values(),
        ], 'Section updated.');
    }

    public function destroySection(Request $request, CourseSection $section): JsonResponse
    {
        $this->academy->deleteSection($request->user(), $section);

        return ApiResponse::success(null, 'Section deleted.');
    }

    public function storeLesson(StoreLessonRequest $request, CourseSection $section): JsonResponse
    {
        $lesson = $this->academy->createLesson(
            $request->user(),
            $section,
            $request->validated(),
            $request->file('image'),
            $request->file('resource')
        );

        return ApiResponse::success($this->lessonPayload($lesson), 'Lesson created.', 201);
    }

    public function updateLesson(UpdateLessonRequest $request, CourseLesson $lesson): JsonResponse
    {
        $updated = $this->academy->updateLesson($request->user(), $lesson, $request->validated());

        return ApiResponse::success($this->lessonPayload($updated), 'Lesson updated.');
    }

    public function uploadLessonImage(UploadImageRequest $request, CourseLesson $lesson): JsonResponse
    {
        $updated = $this->academy->uploadLessonImage($request->user(), $lesson, $request->file('image'));

        return ApiResponse::success($this->lessonPayload($updated), 'Lesson image updated.');
    }

    public function uploadLessonResource(UploadResourceRequest $request, CourseLesson $lesson): JsonResponse
    {
        $updated = $this->academy->uploadLessonResource($request->user(), $lesson, $request->file('resource'));

        return ApiResponse::success($this->lessonPayload($updated), 'Lesson resource uploaded.');
    }

    public function destroyLesson(Request $request, CourseLesson $lesson): JsonResponse
    {
        $this->academy->deleteLesson($request->user(), $lesson);

        return ApiResponse::success(null, 'Lesson deleted.');
    }

    public function announce(StoreAnnouncementRequest $request, Course $course): JsonResponse
    {
        $announcement = $this->academy->announce($request->user(), $course, $request->validated('title'), $request->validated('body'));

        return ApiResponse::success([
            'id' => $announcement->id,
            'title' => $announcement->title,
            'body' => $announcement->body,
            'createdAt' => $announcement->created_at?->toISOString(),
        ], 'Announcement posted to enrolled students.', 201);
    }

    public function stats(Request $request): JsonResponse
    {
        return ApiResponse::success($this->academy->instructorStats($request->user()));
    }

    private function lessonPayload(CourseLesson $lesson): array
    {
        $mediaDisk = (string) config('filesystems.media_disk', 'public');

        return [
            'id' => $lesson->id,
            'courseId' => $lesson->course_id,
            'sectionId' => $lesson->section_id,
            'title' => $lesson->title,
            'contentType' => $lesson->content_type,
            'body' => $lesson->body,
            'imageUrl' => $lesson->image_path ? Storage::disk($mediaDisk)->url($lesson->image_path) : null,
            'videoUrl' => $lesson->video_url,
            'resourceName' => $lesson->resource_name,
            'hasResource' => $lesson->resource_path !== null,
            'resourceDownloadUrl' => $lesson->resource_path ? '/api/v1/academy/lessons/'.$lesson->id.'/resource' : null,
            'durationMinutes' => $lesson->duration_minutes,
            'position' => $lesson->position,
        ];
    }
}
