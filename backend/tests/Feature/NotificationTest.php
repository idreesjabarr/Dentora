<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Quiz;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    public function test_notification_list_mark_read_and_mark_all_read(): void
    {
        $user = $this->makeAppUser('student');
        $other = $this->makeAppUser('student');
        $admin = $this->makeAppUser('dentist', 'admin');

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/notifications')
            ->assertOk()->assertJsonPath('meta.total', 0);

        // Trigger a verification notification for a dentist and check ownership isolation.
        $dentist = $this->makeAppUser('dentist');
        $dentist->profile->update(['verification_status' => 'pending']);
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$dentist->id.'/verification', [
            'decision' => 'approved', 'note' => 'Checked',
        ])->assertOk();

        $list = $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/notifications')->assertOk();
        $list->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.unread', 1)
            ->assertJsonPath('data.0.kind', 'verification')
            ->assertJsonPath('data.0.read', false)
            ->assertJsonPath('data.0.params.status', 'verified');
        $this->assertNotNull($list->json('data.0.createdAt'));
        $notificationId = $list->json('data.0.id');

        // Another user cannot read or mark it.
        $this->actingAs($other, 'sanctum')->postJson('/api/v1/notifications/'.$notificationId.'/read')->assertStatus(404);

        $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/notifications/unread-count')
            ->assertOk()->assertJsonPath('data.unread', 1);

        $this->actingAs($dentist, 'sanctum')->postJson('/api/v1/notifications/'.$notificationId.'/read')
            ->assertOk()->assertJsonPath('data.read', true);

        $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/notifications/unread-count')
            ->assertOk()->assertJsonPath('data.unread', 0);

        // Second notification then mark all read.
        $limb = $this->makeAppUser('student');
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$dentist->id.'/verification', [
            'decision' => 'rejected', 'note' => 'Needs documents',
        ])->assertOk();

        $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/notifications?filter=unread')
            ->assertOk()->assertJsonPath('meta.total', 1);

        $this->actingAs($dentist, 'sanctum')->postJson('/api/v1/notifications/read-all')
            ->assertOk()->assertJsonPath('data.updated', 1);

        $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/notifications?filter=unread')
            ->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_quiz_result_and_enrollment_create_notifications(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');

        $quizId = $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes', [
            'title' => 'Notification quiz',
            'pass_score' => 50,
        ])->assertCreated()->json('data.id');
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quizId.'/questions', [
            'question' => 'Q1',
            'type' => 'single',
            'options' => [
                ['option_text' => 'Right', 'is_correct' => true],
                ['option_text' => 'Wrong', 'is_correct' => false],
            ],
        ])->assertCreated();
        $quiz = Quiz::findOrFail($quizId);
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/quizzes/manage/quizzes/'.$quizId.'/publish')->assertOk();

        $attempt = $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/'.$quiz->slug.'/attempts')->assertCreated();
        $question = $attempt->json('data.questions.0');
        $rightId = collect($question['options'])->firstWhere('optionText', 'Right')['id'];

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/quizzes/attempts/'.$attempt->json('data.id').'/submit', [
            'answers' => [['question_id' => $question['id'], 'option_ids' => [$rightId]]],
        ])->assertOk();

        $kinds = $student->notifications()->get()->map(fn ($n) => $n->data['kind'])->all();
        $this->assertContains('quiz_result', $kinds);

        // Enrollment notification through the academy.
        $courseId = $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses', ['title' => 'Enrollment course'])
            ->assertCreated()->json('data.id');
        $sectionId = $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$courseId.'/sections', ['title' => 'Intro'])
            ->assertCreated()->json('data.id');
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/sections/'.$sectionId.'/lessons', [
            'title' => 'Welcome', 'content_type' => 'text', 'body' => 'Hello learners',
        ])->assertCreated();
        $course = Course::findOrFail($courseId);
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$courseId.'/publish')->assertOk();
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')->assertOk();

        $kinds = $student->notifications()->get()->map(fn ($n) => $n->data['kind'])->all();
        $this->assertContains('enrollment', $kinds);
    }
}
