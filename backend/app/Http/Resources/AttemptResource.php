<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttemptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $attempt = $this->resource;
        $quiz = $attempt->quiz;
        $submitted = $attempt->status === 'submitted';
        $answers = $attempt->answers->keyBy('question_id');

        $questions = $quiz->questions->map(function ($question) use ($answers, $submitted) {
            $base = [
                'id' => $question->id,
                'question' => $question->question,
                'type' => $question->type,
                'points' => $question->points,
                'position' => $question->position,
            ];

            if ($submitted) {
                $answer = $answers->get($question->id);

                return array_merge($base, [
                    'explanation' => $question->explanation,
                    'options' => $question->options->map(fn ($option) => [
                        'id' => $option->id,
                        'optionText' => $option->option_text,
                        'isCorrect' => $option->is_correct,
                        'position' => $option->position,
                    ])->values(),
                    'selectedOptionIds' => $answer?->selected_options ?? [],
                    'isCorrect' => (bool) ($answer?->is_correct ?? false),
                    'pointsAwarded' => (int) ($answer?->points_awarded ?? 0),
                ]);
            }

            return array_merge($base, [
                'options' => $question->options->map(fn ($option) => [
                    'id' => $option->id,
                    'optionText' => $option->option_text,
                ])->values(),
            ]);
        })->values();

        $expiresAt = null;
        $remainingSeconds = null;
        if (! $submitted && $quiz->time_limit_minutes) {
            $expiresAt = $attempt->started_at->copy()->addMinutes($quiz->time_limit_minutes);
            $remainingSeconds = max(0, (int) now()->diffInSeconds($expiresAt, false));
        }

        return [
            'id' => $attempt->id,
            'quizId' => $attempt->quiz_id,
            'quiz' => [
                'id' => $quiz->id,
                'title' => $quiz->title,
                'slug' => $quiz->slug,
                'description' => $quiz->description,
                'passScore' => $quiz->pass_score,
                'timeLimitMinutes' => $quiz->time_limit_minutes,
            ],
            'status' => $attempt->status,
            'startedAt' => $attempt->started_at?->toISOString(),
            'submittedAt' => $attempt->submitted_at?->toISOString(),
            'score' => $attempt->score,
            'maxScore' => $attempt->max_score,
            'percentage' => $attempt->percentage !== null ? (float) $attempt->percentage : null,
            'passed' => $attempt->passed,
            'timedOut' => (bool) $attempt->timed_out,
            'timeSpentSeconds' => $attempt->time_spent_seconds,
            'expiresAt' => $expiresAt?->toISOString(),
            'remainingSeconds' => $remainingSeconds,
            'questions' => $questions,
        ];
    }
}
