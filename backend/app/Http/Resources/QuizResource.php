<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuizResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'timeLimitMinutes' => $this->time_limit_minutes,
            'passScore' => $this->pass_score,
            'maxAttempts' => $this->max_attempts,
            'shuffleQuestions' => $this->shuffle_questions,
            'status' => $this->status,
            'availableFrom' => $this->available_from?->toISOString(),
            'availableUntil' => $this->available_until?->toISOString(),
            'publishedAt' => $this->published_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'slug' => $this->category->slug,
                'name' => $this->category->nameFor(),
            ] : null),
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
            ] : null),
            'questionsCount' => $this->whenCounted('questions'),
            'submittedAttemptsCount' => $this->whenCounted('submitted_attempts_count'),
        ];
    }
}
