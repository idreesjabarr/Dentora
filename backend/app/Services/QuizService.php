<?php

namespace App\Services;

use App\Models\Quiz;
use App\Models\QuizAnswer;
use App\Models\QuizAttempt;
use App\Models\QuizQuestion;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class QuizService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    // ----- Catalog & attempts -----

    public function listPublished(array $filters, User $user): LengthAwarePaginator
    {
        return Quiz::query()
            ->published()
            ->with(['category', 'creator.profile'])
            ->withCount(['questions', 'attempts as submitted_attempts_count' => fn ($query) => $query->where('status', QuizAttempt::STATUS_SUBMITTED)])
            ->when($filters['category'] ?? null, fn ($query, $slug) => $query->whereHas('category', fn ($q) => $q->where('slug', $slug)))
            ->when($filters['q'] ?? null, function ($query, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $query->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(description) LIKE ?', [$like]);
                });
            })
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    public function findQuizForUser(string $slug, User $user): Quiz
    {
        $quiz = Quiz::with(['category', 'creator.profile', 'questions.options'])
            ->where('slug', $slug)
            ->firstOrFail();

        if (! $quiz->isPublished() && ! Gate::forUser($user)->allows('update', $quiz)) {
            abort(404);
        }

        return $quiz;
    }

    public function startAttempt(User $user, string $slug): QuizAttempt
    {
        $quiz = Quiz::with('questions.options')->where('slug', $slug)->firstOrFail();

        if (! $quiz->isPublished()) {
            abort(404);
        }

        $this->assertAvailable($quiz);

        $submitted = QuizAttempt::where('quiz_id', $quiz->id)
            ->where('user_id', $user->id)
            ->where('status', QuizAttempt::STATUS_SUBMITTED)
            ->count();

        if ($quiz->max_attempts !== null && $submitted >= $quiz->max_attempts) {
            throw ValidationException::withMessages(['quiz' => ['You have reached the maximum number of attempts for this quiz.']]);
        }

        $existing = QuizAttempt::where('quiz_id', $quiz->id)
            ->where('user_id', $user->id)
            ->where('status', QuizAttempt::STATUS_IN_PROGRESS)
            ->latest('id')
            ->first();

        if ($existing) {
            return $existing->load(['quiz', 'answers']);
        }

        $attempt = QuizAttempt::create([
            'quiz_id' => $quiz->id,
            'user_id' => $user->id,
            'started_at' => now(),
            'status' => QuizAttempt::STATUS_IN_PROGRESS,
        ]);

        $this->audit->log('quiz.attempt_started', $quiz, 'Quiz attempt started.', ['attempt_id' => $attempt->id], $user->id);

        return $attempt->load(['quiz', 'answers']);
    }

    public function attemptForUser(User $user, QuizAttempt $attempt): QuizAttempt
    {
        if ((int) $attempt->user_id !== (int) $user->id) {
            throw new AccessDeniedHttpException('This attempt belongs to another user.');
        }

        return $attempt->load(['quiz.category', 'quiz.questions.options', 'answers']);
    }

    public function submitAttempt(User $user, QuizAttempt $attempt, array $answers): QuizAttempt
    {
        if ((int) $attempt->user_id !== (int) $user->id) {
            throw new AccessDeniedHttpException('This attempt belongs to another user.');
        }

        if ($attempt->isSubmitted()) {
            throw new ConflictHttpException('This attempt has already been submitted.');
        }

        return DB::transaction(function () use ($user, $attempt, $answers) {
            $quiz = Quiz::with(['questions.options'])->findOrFail($attempt->quiz_id);
            $answersByQuestion = collect($answers)->keyBy(fn ($item) => (int) ($item['question_id'] ?? 0));

            $score = 0;
            $maxScore = 0;

            foreach ($quiz->questions as $question) {
                $maxScore += (int) $question->points;

                $submitted = $answersByQuestion->get((int) $question->id);
                $rawSelected = is_array($submitted['option_ids'] ?? null) ? $submitted['option_ids'] : [];
                $validIds = $question->options->pluck('id')->map(fn ($id) => (int) $id)->all();
                $selected = array_values(array_unique(array_intersect(array_map('intval', $rawSelected), $validIds)));
                sort($selected);

                $correctIds = $question->correctOptionIds();
                sort($correctIds);

                $isCorrect = $question->type === QuizQuestion::TYPE_SINGLE
                    ? count($selected) === 1 && $selected === $correctIds
                    : count($selected) > 0 && $selected === $correctIds;

                $points = $isCorrect ? (int) $question->points : 0;
                $score += $points;

                QuizAnswer::updateOrCreate(
                    ['attempt_id' => $attempt->id, 'question_id' => $question->id],
                    [
                        'selected_options' => $selected,
                        'is_correct' => $isCorrect,
                        'points_awarded' => $points,
                        'answered_at' => now(),
                    ]
                );
            }

            $maxScore = max($maxScore, 1);
            $percentage = round($score / $maxScore * 100, 2);
            $passed = $percentage >= (int) $quiz->pass_score;
            $elapsed = max(0, (int) $attempt->started_at->diffInSeconds(now()));
            $timedOut = $quiz->time_limit_minutes !== null && $elapsed > $quiz->time_limit_minutes * 60;

            $attempt->update([
                'submitted_at' => now(),
                'status' => QuizAttempt::STATUS_SUBMITTED,
                'score' => $score,
                'max_score' => $maxScore,
                'percentage' => $percentage,
                'passed' => $passed,
                'timed_out' => $timedOut,
                'time_spent_seconds' => $elapsed,
            ]);

            $this->audit->log('quiz.attempt_submitted', $quiz, 'Quiz attempt submitted and graded.', [
                'attempt_id' => $attempt->id,
                'percentage' => $percentage,
                'passed' => $passed,
            ], $user->id);

            $this->notifications->send(
                $user,
                'quiz_result',
                'Quiz result available',
                'You scored '.$percentage.'% on "'.$quiz->title.'"'.($passed ? ' — passed.' : ' — not passed yet.'),
                '/quizzes/attempts/'.$attempt->id,
                ['quiz' => $quiz->title, 'percentage' => $percentage, 'passed' => $passed]
            );

            return $attempt->fresh(['quiz.category', 'answers', 'quiz.questions.options']);
        });
    }

    public function history(User $user, array $filters): LengthAwarePaginator
    {
        return QuizAttempt::query()
            ->with(['quiz.category', 'quiz.questions.options', 'answers'])
            ->where('user_id', $user->id)
            ->where('status', QuizAttempt::STATUS_SUBMITTED)
            ->orderByDesc('submitted_at')
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function studentStats(User $user): array
    {
        $attempts = QuizAttempt::where('user_id', $user->id)->where('status', QuizAttempt::STATUS_SUBMITTED);

        $total = (clone $attempts)->count();
        $avg = (float) (clone $attempts)->avg('percentage');
        $best = (clone $attempts)->max('percentage');
        $passed = (clone $attempts)->where('passed', true)->count();

        return [
            'totalAttempts' => $total,
            'averagePercentage' => $total > 0 ? round($avg, 2) : 0,
            'bestPercentage' => $total > 0 ? (float) $best : 0,
            'passedAttempts' => $passed,
            'passRate' => $total > 0 ? round($passed / $total * 100, 2) : 0,
            'quizzesTaken' => (clone $attempts)->distinct('quiz_id')->count('quiz_id'),
        ];
    }

    // ----- Management -----

    public function manageQuizzes(User $user, array $filters): LengthAwarePaginator
    {
        $manageAll = $user->hasPermission('quizzes.manage_all');

        if (! $manageAll && ! $user->hasPermission('quizzes.manage')) {
            throw new AccessDeniedHttpException('You are not allowed to manage quizzes.');
        }

        return Quiz::query()
            ->with(['category', 'creator.profile'])
            ->withCount('questions')
            ->when(! $manageAll, fn ($query) => $query->where('creator_id', $user->id))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['q'] ?? null, function ($query, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $query->whereRaw('LOWER(title) LIKE ?', [$like]);
            })
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function createQuiz(User $user, array $data): Quiz
    {
        if (! $user->hasPermission('quizzes.manage') && ! $user->hasPermission('quizzes.manage_all')) {
            throw new AccessDeniedHttpException('You are not allowed to manage quizzes.');
        }

        $quiz = Quiz::create([
            'creator_id' => $user->id,
            'category_id' => $data['category_id'] ?? null,
            'title' => $data['title'],
            'slug' => $this->uniqueSlug($data['title']),
            'description' => $data['description'] ?? null,
            'time_limit_minutes' => $data['time_limit_minutes'] ?? null,
            'pass_score' => $data['pass_score'] ?? 60,
            'max_attempts' => $data['max_attempts'] ?? null,
            'shuffle_questions' => (bool) ($data['shuffle_questions'] ?? false),
            'available_from' => $data['available_from'] ?? null,
            'available_until' => $data['available_until'] ?? null,
            'status' => Quiz::STATUS_DRAFT,
        ]);

        $this->audit->log('quiz.created', $quiz, 'Quiz created.', ['title' => $quiz->title], $user->id);

        return $quiz->fresh(['category', 'creator.profile']);
    }

    public function updateQuiz(User $user, Quiz $quiz, array $data): Quiz
    {
        Gate::forUser($user)->authorize('update', $quiz);

        $quiz->fill([
            'title' => $data['title'] ?? $quiz->title,
            'description' => array_key_exists('description', $data) ? $data['description'] : $quiz->description,
            'category_id' => array_key_exists('category_id', $data) ? $data['category_id'] : $quiz->category_id,
            'time_limit_minutes' => array_key_exists('time_limit_minutes', $data) ? $data['time_limit_minutes'] : $quiz->time_limit_minutes,
            'pass_score' => $data['pass_score'] ?? $quiz->pass_score,
            'max_attempts' => array_key_exists('max_attempts', $data) ? $data['max_attempts'] : $quiz->max_attempts,
            'shuffle_questions' => $data['shuffle_questions'] ?? $quiz->shuffle_questions,
            'available_from' => array_key_exists('available_from', $data) ? $data['available_from'] : $quiz->available_from,
            'available_until' => array_key_exists('available_until', $data) ? $data['available_until'] : $quiz->available_until,
        ]);
        $quiz->save();

        $this->audit->log('quiz.updated', $quiz, 'Quiz updated.', ['quiz_id' => $quiz->id], $user->id);

        return $quiz->fresh(['category', 'creator.profile', 'questions.options']);
    }

    public function deleteQuiz(User $user, Quiz $quiz): void
    {
        Gate::forUser($user)->authorize('delete', $quiz);

        DB::transaction(function () use ($user, $quiz) {
            $this->audit->log('quiz.deleted', $quiz, 'Quiz deleted.', ['title' => $quiz->title], $user->id);
            $quiz->delete();
        });
    }

    public function publishQuiz(User $user, Quiz $quiz): Quiz
    {
        Gate::forUser($user)->authorize('update', $quiz);

        $quiz->load('questions.options');

        if ($quiz->questions->isEmpty()) {
            throw ValidationException::withMessages(['questions' => ['Add at least one question before publishing this quiz.']]);
        }

        $errors = [];
        foreach ($quiz->questions as $index => $question) {
            $options = $question->options;
            $correct = $options->where('is_correct', true)->count();
            $number = $index + 1;

            if (trim((string) $question->question) === '') {
                $errors['questions'][] = "Question {$number} has no text.";
            }
            if ($options->count() < 2) {
                $errors['questions'][] = "Question {$number} needs at least two options.";
            }
            if ($question->type === QuizQuestion::TYPE_SINGLE && $correct !== 1) {
                $errors['questions'][] = "Question {$number} must have exactly one correct answer.";
            }
            if ($question->type === QuizQuestion::TYPE_MULTIPLE && $correct < 1) {
                $errors['questions'][] = "Question {$number} must have at least one correct answer.";
            }
            foreach ($options as $option) {
                if (trim((string) $option->option_text) === '') {
                    $errors['questions'][] = "Question {$number} has an empty option.";
                }
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        $quiz->update([
            'status' => Quiz::STATUS_PUBLISHED,
            'published_at' => $quiz->published_at ?? now(),
        ]);

        $this->audit->log('quiz.published', $quiz, 'Quiz published.', ['quiz_id' => $quiz->id], $user->id);

        return $quiz->fresh(['category', 'creator.profile', 'questions.options']);
    }

    public function unpublishQuiz(User $user, Quiz $quiz): Quiz
    {
        Gate::forUser($user)->authorize('update', $quiz);

        $quiz->update(['status' => Quiz::STATUS_DRAFT]);

        $this->audit->log('quiz.unpublished', $quiz, 'Quiz moved to draft.', ['quiz_id' => $quiz->id], $user->id);

        return $quiz->fresh(['category', 'creator.profile', 'questions.options']);
    }

    public function createQuestion(User $user, Quiz $quiz, array $data): QuizQuestion
    {
        Gate::forUser($user)->authorize('manageQuestions', $quiz);

        $options = $data['options'] ?? [];
        $this->assertValidOptions($data['type'] ?? 'single', $options);

        return DB::transaction(function () use ($user, $quiz, $data, $options) {
            $question = $quiz->questions()->create([
                'question' => $data['question'],
                'type' => $data['type'] ?? 'single',
                'explanation' => $data['explanation'] ?? null,
                'points' => $data['points'] ?? 1,
                'position' => $data['position'] ?? ((int) $quiz->questions()->max('position') + 1),
            ]);

            foreach (array_values($options) as $index => $option) {
                $question->options()->create([
                    'option_text' => $option['option_text'],
                    'is_correct' => (bool) ($option['is_correct'] ?? false),
                    'position' => $option['position'] ?? $index + 1,
                ]);
            }

            $this->audit->log('quiz.question_created', $quiz, 'Quiz question added.', ['question_id' => $question->id], $user->id);

            return $question->fresh(['options']);
        });
    }

    public function updateQuestion(User $user, QuizQuestion $question, array $data): QuizQuestion
    {
        $quiz = $question->quiz;
        Gate::forUser($user)->authorize('manageQuestions', $quiz);

        $type = $data['type'] ?? $question->type;
        $options = $data['options'] ?? null;

        if ($options !== null) {
            $this->assertValidOptions($type, $options);
        }

        return DB::transaction(function () use ($user, $question, $quiz, $data, $type, $options) {
            $question->fill([
                'question' => $data['question'] ?? $question->question,
                'type' => $type,
                'explanation' => array_key_exists('explanation', $data) ? $data['explanation'] : $question->explanation,
                'points' => $data['points'] ?? $question->points,
                'position' => $data['position'] ?? $question->position,
            ]);
            $question->save();

            if ($options !== null) {
                $existing = $question->options()->get()->keyBy('id');
                $keptIds = [];

                foreach (array_values($options) as $index => $option) {
                    $optionId = isset($option['id']) ? (int) $option['id'] : null;
                    if ($optionId && $existing->has($optionId)) {
                        $model = $existing->get($optionId);
                        $model->update([
                            'option_text' => $option['option_text'],
                            'is_correct' => (bool) ($option['is_correct'] ?? false),
                            'position' => $option['position'] ?? $index + 1,
                        ]);
                        $keptIds[] = $model->id;
                    } else {
                        $created = $question->options()->create([
                            'option_text' => $option['option_text'],
                            'is_correct' => (bool) ($option['is_correct'] ?? false),
                            'position' => $option['position'] ?? $index + 1,
                        ]);
                        $keptIds[] = $created->id;
                    }
                }

                $question->options()->whereNotIn('id', $keptIds)->delete();
            }

            $this->audit->log('quiz.question_updated', $quiz, 'Quiz question updated.', ['question_id' => $question->id], $user->id);

            return $question->fresh(['options']);
        });
    }

    public function deleteQuestion(User $user, QuizQuestion $question): void
    {
        $quiz = $question->quiz;
        Gate::forUser($user)->authorize('manageQuestions', $quiz);

        $question->delete();

        $this->audit->log('quiz.question_deleted', $quiz, 'Quiz question deleted.', ['question_id' => $question->id], $user->id);
    }

    public function quizStats(Quiz $quiz): array
    {
        $submitted = QuizAttempt::where('quiz_id', $quiz->id)->where('status', QuizAttempt::STATUS_SUBMITTED);

        $count = (clone $submitted)->count();
        $passed = (clone $submitted)->where('passed', true)->count();

        return [
            'attempts' => QuizAttempt::where('quiz_id', $quiz->id)->count(),
            'submittedAttempts' => $count,
            'averagePercentage' => $count > 0 ? round((float) (clone $submitted)->avg('percentage'), 2) : 0,
            'highestPercentage' => $count > 0 ? (float) (clone $submitted)->max('percentage') : 0,
            'lowestPercentage' => $count > 0 ? (float) (clone $submitted)->min('percentage') : 0,
            'passedAttempts' => $passed,
            'passRate' => $count > 0 ? round($passed / $count * 100, 2) : 0,
        ];
    }

    // ----- Helpers -----

    public function assertAvailable(Quiz $quiz): void
    {
        $now = now();

        if ($quiz->available_from && $now->lt($quiz->available_from)) {
            throw ValidationException::withMessages(['quiz' => ['This quiz is not available yet.']]);
        }

        if ($quiz->available_until && $now->gt($quiz->available_until)) {
            throw ValidationException::withMessages(['quiz' => ['This quiz is no longer available.']]);
        }
    }

    private function assertValidOptions(string $type, array $options): void
    {
        $errors = [];

        if (count($options) < 2) {
            $errors[] = 'A question needs at least two options.';
        }

        $correct = 0;
        foreach ($options as $option) {
            if (trim((string) ($option['option_text'] ?? '')) === '') {
                $errors[] = 'Every option needs text.';
            }
            if (! empty($option['is_correct'])) {
                $correct++;
            }
        }

        if ($type === QuizQuestion::TYPE_SINGLE && $correct !== 1) {
            $errors[] = 'Single-answer questions need exactly one correct option.';
        }

        if ($type === QuizQuestion::TYPE_MULTIPLE && $correct < 1) {
            $errors[] = 'Multiple-answer questions need at least one correct option.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(['options' => array_values(array_unique($errors))]);
        }
    }

    private function uniqueSlug(string $title): string
    {
        $base = Str::slug($title);
        if ($base === '') {
            $base = 'quiz';
        }
        $base = substr($base, 0, 120);
        $slug = $base;
        $i = 1;

        while (Quiz::where('slug', $slug)->exists()) {
            $i++;
            $slug = $base.'-'.$i;
        }

        return $slug;
    }
}
