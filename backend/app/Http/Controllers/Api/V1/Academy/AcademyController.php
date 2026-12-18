<?php

namespace App\Http\Controllers\Api\V1\Academy;

use App\Http\Controllers\Controller;
use App\Http\Resources\CourseDetailResource;
use App\Http\Resources\CourseResource;
use App\Http\Resources\EnrollmentResource;
use App\Models\CourseCategory;
use App\Models\CourseLesson;
use App\Services\AcademyService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class AcademyController extends Controller
{
    public function __construct(private readonly AcademyService $academy) {}

    public function categories(): JsonResponse
    {
        $categories = CourseCategory::orderBy('position')->orderBy('id')->get()->map(fn (CourseCategory $category) => [
            'id' => $category->id,
            'slug' => $category->slug,
            'name' => $category->nameFor(),
        ]);

        return ApiResponse::success($categories);
    }

    public function courses(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:60'],
            'sort' => ['nullable', 'string', 'in:latest,title'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->academy->listPublished($filters);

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

    public function course(Request $request, string $slug): JsonResponse
    {
        $course = $this->academy->findCourseBySlug($slug, $request->user());

        return ApiResponse::success(new CourseDetailResource($course));
    }

    public function enroll(Request $request, string $slug): JsonResponse
    {
        $this->academy->enroll($request->user(), $slug);
        $course = $this->academy->findCourseBySlug($slug, $request->user());

        return ApiResponse::success(new CourseDetailResource($course), 'Enrollment confirmed.');
    }

    public function lesson(Request $request, CourseLesson $lesson): JsonResponse
    {
        [$lesson, $completed, $progress] = $this->academy->lessonForUser($request->user(), $lesson);
        $mediaDisk = (string) config('filesystems.media_disk', 'public');

        return ApiResponse::success([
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
            'completed' => $completed,
            'progress' => $progress,
        ]);
    }

    public function completeLesson(Request $request, CourseLesson $lesson): JsonResponse
    {
        $progress = $this->academy->setLessonComplete($request->user(), $lesson, true);

        return ApiResponse::success(['completed' => true, 'progress' => $progress], 'Lesson marked as complete.');
    }

    public function uncompleteLesson(Request $request, CourseLesson $lesson): JsonResponse
    {
        $progress = $this->academy->setLessonComplete($request->user(), $lesson, false);

        return ApiResponse::success(['completed' => false, 'progress' => $progress], 'Lesson marked as incomplete.');
    }

    public function downloadResource(Request $request, CourseLesson $lesson)
    {
        [$lesson] = $this->academy->lessonForUser($request->user(), $lesson);

        if (! $lesson->resource_path) {
            abort(404);
        }

        $disk = Storage::disk((string) config('filesystems.resources_disk', 'local'));

        if (! $disk->exists($lesson->resource_path)) {
            abort(404);
        }

        $name = $lesson->resource_name ?: basename($lesson->resource_path);

        return $disk->download($lesson->resource_path, $name);
    }

    public function myCourses(Request $request): JsonResponse
    {
        $paginator = $this->academy->myCourses($request->user());

        return ApiResponse::success(
            EnrollmentResource::collection($paginator->items()),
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
}
