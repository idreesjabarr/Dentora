<?php

namespace App\Http\Resources;

use App\Models\LessonProgress;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class CourseDetailResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $instructor = $this->instructor;
        $instructorProfile = $instructor?->profile;

        $canManage = $user && (
            $user->hasPermission('academy.courses.manage_all')
            || ($user->hasPermission('academy.courses.manage') && (int) $this->instructor_id === (int) $user->id)
        );

        $enrollment = $user ? $this->enrollments()->where('user_id', $user->id)->first() : null;
        $unlocked = $canManage || $enrollment !== null;

        $lessonIds = [];
        foreach ($this->sections as $section) {
            foreach ($section->lessons as $lesson) {
                $lessonIds[] = $lesson->id;
            }
        }

        $completedIds = $user && $lessonIds !== []
            ? LessonProgress::where('user_id', $user->id)->whereIn('lesson_id', $lessonIds)->pluck('lesson_id')->map(fn ($id) => (int) $id)->all()
            : [];

        $totalLessons = count($lessonIds);

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'summary' => $this->summary,
            'description' => $this->description,
            'thumbnailUrl' => $this->thumbnail_path ? Storage::disk($mediaDisk)->url($this->thumbnail_path) : null,
            'level' => $this->level,
            'status' => $this->status,
            'publishedAt' => $this->published_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'category' => $this->category ? [
                'id' => $this->category->id,
                'slug' => $this->category->slug,
                'name' => $this->category->nameFor(),
            ] : null,
            'instructor' => $instructor ? [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'professionalTitle' => $instructorProfile?->professional_title,
                'specialisation' => $instructorProfile?->specialisation,
                'avatarUrl' => $instructorProfile?->avatar_path
                    ? Storage::disk($mediaDisk)->url($instructorProfile->avatar_path)
                    : null,
                'verified' => $instructorProfile?->verification_status === 'verified',
            ] : null,
            'isEnrolled' => $enrollment !== null,
            'canManage' => $canManage,
            'enrollment' => $enrollment ? [
                'id' => $enrollment->id,
                'status' => $enrollment->status,
                'enrolledAt' => $enrollment->enrolled_at?->toISOString(),
                'completedAt' => $enrollment->completed_at?->toISOString(),
            ] : null,
            'progress' => [
                'completedLessons' => count($completedIds),
                'totalLessons' => $totalLessons,
                'percent' => $totalLessons > 0 ? (int) round(count($completedIds) / $totalLessons * 100) : 0,
            ],
            'announcements' => $unlocked ? $this->announcements->map(fn ($item) => [
                'id' => $item->id,
                'title' => $item->title,
                'body' => $item->body,
                'createdAt' => $item->created_at?->toISOString(),
            ])->values() : [],
            'sections' => $this->sections->map(fn ($section) => [
                'id' => $section->id,
                'title' => $section->title,
                'description' => $section->description,
                'position' => $section->position,
                'lessons' => $section->lessons->map(fn ($lesson) => array_merge([
                    'id' => $lesson->id,
                    'sectionId' => $lesson->section_id,
                    'title' => $lesson->title,
                    'contentType' => $lesson->content_type,
                    'position' => $lesson->position,
                    'durationMinutes' => $lesson->duration_minutes,
                    'locked' => ! $unlocked,
                    'completed' => in_array((int) $lesson->id, $completedIds, true),
                ], $unlocked ? [
                    'body' => $lesson->body,
                    'imageUrl' => $lesson->image_path ? Storage::disk($mediaDisk)->url($lesson->image_path) : null,
                    'videoUrl' => $lesson->video_url,
                    'resourceName' => $lesson->resource_name,
                    'hasResource' => $lesson->resource_path !== null,
                    'resourceDownloadUrl' => $lesson->resource_path ? '/api/v1/academy/lessons/'.$lesson->id.'/resource' : null,
                ] : []))->values(),
            ])->values(),
        ];
    }
}
