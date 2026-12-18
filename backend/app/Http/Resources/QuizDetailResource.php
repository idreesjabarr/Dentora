<?php

namespace App\Http\Resources;

use App\Models\QuizAttempt;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuizDetailResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $canManage = $user && (
            $user->hasPermission('quizzes.manage_all')
            || ($user->hasPermission('quizzes.manage') && (int) $this->creator_id === (int) $user->id)
        );

        $myAttempts = $user
            ? QuizAttempt::where('quiz_id', $this->id)->where('user_id', $user->id)->where('status', QuizAttempt::STATUS_SUBMITTED)->count()
            : 0;

        $now = now();
        $notYet = $this->available_from && $now->lt($this->available_from);
        $closed = $this->available_until && $now->gt($this->available_until);

        return array_merge((new QuizResource($this->resource))->toArray($request), [
            'canManage' => $canManage,
            'mySubmittedAttempts' => $myAttempts,
            'isAvailable' => $this->isPublished() && ! $notYet && ! $closed,
            'availabilityState' => $notYet ? 'not_yet' : ($closed ? 'closed' : 'open'),
            'questions' => $this->questions->map(function ($question) use ($canManage) {
                $base = [
                    'id' => $question->id,
                    'question' => $question->question,
                    'type' => $question->type,
                    'points' => $question->points,
                    'position' => $question->position,
                    'options' => $question->options->map(fn ($option) => array_merge([
                        'id' => $option->id,
                        'optionText' => $option->option_text,
                        'position' => $option->position,
                    ], $canManage ? ['isCorrect' => $option->is_correct] : []))->values(),
                ];

                if ($canManage) {
                    $base['explanation'] = $question->explanation;
                }

                return $base;
            })->values(),
        ]);
    }
}
