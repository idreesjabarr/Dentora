<?php

namespace App\Http\Resources;

use App\Models\LessonProgress;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EnrollmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $course = $this->course;
        $user = $request->user();
        $progress = $this->resource->getAttribute('progress');

        if ($progress === null && $course) {
            $lessonIds = $course->lessons()->pluck('id')->all();
            $total = count($lessonIds);
            $completed = $user && $total > 0
                ? LessonProgress::where('user_id', $user->id)->whereIn('lesson_id', $lessonIds)->count()
                : 0;
            $progress = [
                'completedLessons' => $completed,
                'totalLessons' => $total,
                'percent' => $total > 0 ? (int) round($completed / $total * 100) : 0,
            ];
        }

        return [
            'id' => $this->id,
            'status' => $this->status,
            'enrolledAt' => $this->enrolled_at?->toISOString(),
            'completedAt' => $this->completed_at?->toISOString(),
            'progress' => $progress,
            'course' => $course ? (new CourseResource($course))->toArray($request) : null,
        ];
    }
}
