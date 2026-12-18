<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class CourseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $instructor = $this->instructor;
        $instructorProfile = $instructor?->profile;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'summary' => $this->summary,
            'thumbnailUrl' => $this->thumbnail_path ? Storage::disk($mediaDisk)->url($this->thumbnail_path) : null,
            'level' => $this->level,
            'status' => $this->status,
            'publishedAt' => $this->published_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'slug' => $this->category->slug,
                'name' => $this->category->nameFor(),
            ] : null),
            'instructor' => $this->whenLoaded('instructor', fn () => $instructor ? [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'professionalTitle' => $instructorProfile?->professional_title,
                'specialisation' => $instructorProfile?->specialisation,
                'avatarUrl' => $instructorProfile?->avatar_path
                    ? Storage::disk($mediaDisk)->url($instructorProfile->avatar_path)
                    : null,
                'verified' => $instructorProfile?->verification_status === 'verified',
            ] : null),
            'lessonsCount' => $this->whenCounted('lessons'),
            'enrollmentsCount' => $this->whenCounted('enrollments'),
            'sectionsCount' => $this->whenCounted('sections'),
        ];
    }
}
