<?php

namespace Tests\Feature\Quiz;

use App\Models\Quiz;
use App\Models\QuizCategory;
use App\Models\User;
use Tests\TestCase;

class QuizTest extends TestCase
{
    private function createQuiz(User $owner, array $overrides = []): Quiz
    {
        $response = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes', array_merge([
            'title' => 'Dental anatomy quiz',
            'description' => 'Questions on tooth anatomy',
            'category_id' => QuizCategory::first()->id,
            'pass_score' => 60,
            'time_limit_minutes' => 30,
        ], $overrides))->assertCreated();

        return Quiz::findOrFail($response->json('data.id'));
    }

    private function addQuestion(User $owner, Quiz $quiz, string $type, array $options, array $overrides = []): array
    {
        $response = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id.'/questions', array_merge([
            'question' => 'Sample question?',
            'type' => $type,
            'explanation' => 'Because anatomy.',
            'points' => 5,
            'options' => $options,
        ], $overrides))->assertCreated();

        $questions = $response->json('data.questions');
        $created = end($questions);

        return [$created, $response];
    }

    private function publishStandardQuiz(User $owner): array
    {
        $quiz = $this->createQuiz($owner);

        [$single] = $this->addQuestion($owner, $quiz, 'single', [
            ['option_text' => 'Enamel', 'is_correct' => true],
            ['option_text' => 'Dentin', 'is_correct' => false],
            ['option_text' => 'Pulp', 'is_correct' => false],
        ], ['question' => 'Hardest tissue in the body?']);

        [$multiple] = $this->addQuestion($owner, $quiz, 'multiple', [
            ['option_text' => 'Molars', 'is_correct' => true],
            ['option_text' => 'Incisors', 'is_correct' => false],
            ['option_text' => 'Canines', 'is_correct' => true],
        ], ['question' => 'Which teeth can be multi-rooted?']);

        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id.'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'published');

        return [$quiz->fresh(), $single, $multiple];
    }

    public function test_students_never_receive_answers_or_explanations_before_submission(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz, $single, $multiple] = $this->publishStandardQuiz($instructor);

        $detail = $this->actingAs($student, 'sanctum')->getJson('/api/v1/quizzes/'.$quiz->slug)->assertOk();
        $raw = $detail->getContent();
        $this->assertStringNotContainsString('isCorrect', $raw);
        $this->assertStringNotContainsString('explanation', $raw);
        $detail->assertJsonPath('data.questions.0.options.0.optionText', 'Enamel');

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $attemptRaw = $attempt->getContent();
        $this->assertStringNotContainsString('isCorrect', $attemptRaw);
        $this->assertStringNotContainsString('explanation', $attemptRaw);
        $attempt->assertJsonPath('data.status', 'in_progress')
            ->assertJsonCount(2, 'data.questions');
    }

    public function test_backend_grades_answers_and_ignores_client_supplied_scores(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz, $single, $multiple] = $this->publishStandardQuiz($instructor);

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $attemptId = $attempt->json('data.id');

        $options = [];
        foreach ($attempt->json('data.questions') as $question) {
            if ($question['id'] === $single['id']) {
                $correctSingle = collect($question['options'])->firstWhere('optionText', 'Enamel')['id'];
                $options['single'] = $correctSingle;
                $wrongSingle = collect($question['options'])->firstWhere('optionText', 'Pulp')['id'];
                $options['wrongSingle'] = $wrongSingle;
            } else {
                $options['multiCorrect'] = collect($question['options'])->whereIn('optionText', ['Molars', 'Canines'])->pluck('id')->values()->all();
                $options['multiPartial'] = collect($question['options'])->whereIn('optionText', ['Molars'])->pluck('id')->values()->all();
            }
        }

        $response = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attemptId.'/submit', [
            'score' => 100,
            'percentage' => 100,
            'passed' => true,
            'answers' => [
                ['question_id' => $single['id'], 'option_ids' => [$options['single']]],
                ['question_id' => $multiple['id'], 'option_ids' => $options['multiCorrect']],
            ],
        ])->assertOk();

        $response->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.score', 10)
            ->assertJsonPath('data.maxScore', 10)
            ->assertJsonPath('data.percentage', 100)
            ->assertJsonPath('data.passed', true);

        $this->assertDatabaseHas('quiz_attempts', ['id' => $attemptId, 'score' => 10, 'percentage' => 100, 'passed' => true]);

        // Second attempt: single correct + partial multi (should not be credited).
        $attempt2 = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $graded = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attempt2->json('data.id').'/submit', [
            'answers' => [
                ['question_id' => $single['id'], 'option_ids' => [$options['single']]],
                ['question_id' => $multiple['id'], 'option_ids' => $options['multiPartial']],
            ],
        ])->assertOk();

        $graded->assertJsonPath('data.score', 5)
            ->assertJsonPath('data.percentage', 50)
            ->assertJsonPath('data.passed', false);
    }

    public function test_review_shows_correct_answers_explanations_and_wrong_selections(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz, $single, $multiple] = $this->publishStandardQuiz($instructor);

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $attemptId = $attempt->json('data.id');

        $questions = collect($attempt->json('data.questions'));
        $singleOptions = $questions->firstWhere('id', $single['id'])['options'];
        $wrongId = collect($singleOptions)->firstWhere('optionText', 'Pulp')['id'];
        $multiCorrect = collect($questions->firstWhere('id', $multiple['id'])['options'])->whereIn('optionText', ['Molars', 'Canines'])->pluck('id')->all();

        $submitted = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attemptId.'/submit', [
            'answers' => [
                ['question_id' => $single['id'], 'option_ids' => [$wrongId]],
                ['question_id' => $multiple['id'], 'option_ids' => $multiCorrect],
            ],
        ])->assertOk();

        $submitted->assertJsonPath('data.percentage', 50)
            ->assertJsonPath('data.questions.0.isCorrect', false)
            ->assertJsonPath('data.questions.0.explanation', 'Because anatomy.')
            ->assertJsonPath('data.questions.0.options.0.isCorrect', true)
            ->assertJsonPath('data.questions.1.isCorrect', true);

        // Re-submitting the same attempt is a conflict.
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attemptId.'/submit', ['answers' => []])
            ->assertStatus(409);
    }

    public function test_unpublished_quizzes_are_blocked_for_students_and_owned_by_instructor(): void
    {
        $owner = $this->makeAppUser('instructor');
        $other = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        $admin = $this->makeAppUser('dentist', 'admin');
        $quiz = $this->createQuiz($owner);

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/quizzes/'.$quiz->slug)->assertStatus(404);
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertStatus(404);
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/quizzes')->assertOk()->assertJsonPath('meta.total', 0);

        $this->actingAs($owner, 'sanctum')->getJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id)->assertOk();
        $this->actingAs($other, 'sanctum')->getJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id)->assertStatus(403);
        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id, ['title' => 'Hijack'])->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id)->assertOk();

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes', ['title' => 'Nope'])->assertStatus(403);
    }

    public function test_publish_requires_valid_questions(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $quiz = $this->createQuiz($instructor);

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id.'/publish')
            ->assertStatus(422)->assertJsonValidationErrors(['questions']);

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id.'/questions', [
            'question' => 'Bad single',
            'type' => 'single',
            'options' => [
                ['option_text' => 'A', 'is_correct' => true],
                ['option_text' => 'B', 'is_correct' => true],
                ['option_text' => 'C', 'is_correct' => false],
            ],
        ])->assertStatus(422)->assertJsonValidationErrors(['options']);
    }

    public function test_student_cannot_access_or_submit_another_users_attempt(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $owner = $this->makeAppUser('student');
        $intruder = $this->makeAppUser('student');
        [$quiz] = $this->publishStandardQuiz($instructor);

        $attempt = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $attemptId = $attempt->json('data.id');

        $this->actingAs($intruder, 'sanctum')->getJson('/api/v1/quizzes/attempts/'.$attemptId)->assertStatus(403);
        $this->actingAs($intruder, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attemptId.'/submit', ['answers' => []])->assertStatus(403);
        $this->assertDatabaseHas('quiz_attempts', ['id' => $attemptId, 'status' => 'in_progress']);
    }

    public function test_attempt_history_and_student_statistics(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz, $single, $multiple] = $this->publishStandardQuiz($instructor);

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $questions = collect($attempt->json('data.questions'));
        $singleCorrect = collect($questions->firstWhere('id', $single['id'])['options'])->firstWhere('optionText', 'Enamel')['id'];
        $multiCorrect = collect($questions->firstWhere('id', $multiple['id'])['options'])->whereIn('optionText', ['Molars', 'Canines'])->pluck('id')->all();

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attempt->json('data.id').'/submit', [
            'answers' => [
                ['question_id' => $single['id'], 'option_ids' => [$singleCorrect]],
                ['question_id' => $multiple['id'], 'option_ids' => $multiCorrect],
            ],
        ])->assertOk();

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/quizzes/my/attempts')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.score', 10);

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/quizzes/my/stats')
            ->assertOk()
            ->assertJsonPath('data.totalAttempts', 1)
            ->assertJsonPath('data.passedAttempts', 1)
            ->assertJsonPath('data.averagePercentage', 100);
    }

    public function test_attempt_limits_and_availability_window_are_enforced(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz, $single, $multiple] = $this->publishStandardQuiz($instructor);
        $quiz->update(['max_attempts' => 1]);

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attempt->json('data.id').'/submit', ['answers' => []])->assertOk();

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')
            ->assertStatus(422)->assertJsonValidationErrors(['quiz']);

        $quiz->update(['max_attempts' => null, 'available_from' => now()->addDay()]);
        $other = $this->makeAppUser('student');
        $this->actingAs($other, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')
            ->assertStatus(422)->assertJsonValidationErrors(['quiz']);

        $quiz->update(['available_from' => null, 'available_until' => now()->subDay()]);
        $this->actingAs($other, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')
            ->assertStatus(422)->assertJsonValidationErrors(['quiz']);
    }

    public function test_quiz_attempts_are_rate_limited(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        [$quiz] = $this->publishStandardQuiz($instructor);

        for ($i = 0; $i < 15; $i++) {
            $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        }

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertStatus(429);
    }
}
