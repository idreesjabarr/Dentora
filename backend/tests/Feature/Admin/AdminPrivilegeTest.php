<?php

namespace Tests\Feature\Admin;

use App\Models\Course;
use App\Models\Quiz;
use App\Models\User;
use Tests\TestCase;

class AdminPrivilegeTest extends TestCase
{
    public function test_admin_can_suspend_and_reactivate_regular_users_with_audit(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $student = $this->makeAppUser('student');

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$student->id.'/status', ['status' => 'suspended'])
            ->assertOk()->assertJsonPath('data.status', 'suspended');
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.user_status_updated', 'auditable_id' => (string) $student->id]);

        // Suspended user cannot use the API.
        $this->actingAs($student->fresh(), 'sanctum')->getJson('/api/v1/me')->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$student->id.'/status', ['status' => 'active'])
            ->assertOk()->assertJsonPath('data.status', 'active');
        $this->actingAs($student->fresh(), 'sanctum')->getJson('/api/v1/me')->assertOk();
    }

    public function test_admin_cannot_escalate_self_or_modify_super_admin(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $superAdmin = $this->makeAppUser('dentist', 'super_admin');
        $otherAdmin = $this->makeAppUser('dentist', 'admin');

        // No self status change.
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$admin->id.'/status', ['status' => 'suspended'])
            ->assertStatus(422);

        // Cannot suspend another admin or super admin.
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$otherAdmin->id.'/status', ['status' => 'suspended'])
            ->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$superAdmin->id.'/status', ['status' => 'suspended'])
            ->assertStatus(403);

        // Cannot elevate own role through role endpoint.
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$admin->id.'/role', ['role' => 'super_admin'])
            ->assertStatus(403);
        $this->assertFalse($admin->fresh()->hasRole('super_admin'));

        // Super admin can suspend an admin (not themselves) and cannot be left without another active super admin.
        $this->actingAs($superAdmin, 'sanctum')->patchJson('/api/v1/admin/users/'.$otherAdmin->id.'/status', ['status' => 'suspended'])
            ->assertOk()->assertJsonPath('data.status', 'suspended');
        $this->actingAs($superAdmin, 'sanctum')->patchJson('/api/v1/admin/users/'.$superAdmin->id.'/status', ['status' => 'suspended'])
            ->assertStatus(422);
    }

    public function test_regular_users_and_moderators_cannot_use_management_endpoints(): void
    {
        $student = $this->makeAppUser('student');
        $moderator = $this->makeAppUser('dentist', 'moderator');
        $target = $this->makeAppUser('student');
        $course = Course::create(['title' => 'Some course', 'slug' => 'some-course', 'status' => Course::STATUS_PUBLISHED, 'published_at' => now()]);
        $quiz = Quiz::create(['title' => 'Some quiz', 'slug' => 'some-quiz', 'status' => Quiz::STATUS_PUBLISHED, 'published_at' => now()]);

        foreach ([$student, $moderator] as $actor) {
            $this->actingAs($actor, 'sanctum')->patchJson('/api/v1/admin/users/'.$target->id.'/status', ['status' => 'suspended'])->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->getJson('/api/v1/admin/verifications')->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->getJson('/api/v1/admin/audit-logs')->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->getJson('/api/v1/admin/overview')->assertStatus($actor === $moderator ? 200 : 403);
            $this->actingAs($actor, 'sanctum')->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'instructor'])->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->patchJson('/api/v1/academy/manage/courses/'.$course->id, ['title' => 'Nope'])->assertStatus(403);
            $this->actingAs($actor, 'sanctum')->patchJson('/api/v1/quizzes/manage/quizzes/'.$quiz->id, ['title' => 'Nope'])->assertStatus(403);
        }

        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/admin/moderation/reports')->assertOk();
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/moderation/reports')->assertStatus(403);
        $this->assertDatabaseHas('users', ['id' => $target->id, 'status' => 'active']);
    }

    public function test_verification_queue_lists_only_requested_profiles_and_admin_controls_decision(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $pending = $this->makeAppUser('dentist', null, ['verification_status' => 'pending']);
        $this->makeAppUser('dentist', null, ['verification_status' => 'unverified']);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/verifications')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $pending->id);

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$pending->id.'/verification', [
            'decision' => 'approved', 'note' => 'Documents verified',
        ])->assertOk()->assertJsonPath('data.profile.verificationStatus', 'verified');

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/verifications')->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_admin_overview_reports_phase02_statistics(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');

        $course = Course::create([
            'instructor_id' => $instructor->id, 'title' => 'Live course', 'slug' => 'live-course',
            'status' => Course::STATUS_PUBLISHED, 'published_at' => now(),
        ]);
        Course::create(['instructor_id' => $instructor->id, 'title' => 'Draft course', 'slug' => 'draft-course', 'status' => Course::STATUS_DRAFT]);
        $quiz = Quiz::create([
            'creator_id' => $instructor->id, 'title' => 'Live quiz', 'slug' => 'live-quiz',
            'status' => Quiz::STATUS_PUBLISHED, 'published_at' => now(), 'pass_score' => 50,
        ]);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/overview')
            ->assertOk()
            ->assertJsonPath('data.academy.courses_total', 2)
            ->assertJsonPath('data.academy.courses_published', 1)
            ->assertJsonPath('data.quizzes.total', 1)
            ->assertJsonStructure(['data' => ['roles', 'academy', 'quizzes', 'moderation', 'recent_audit']]);

        $this->assertNotNull($course->id);
        $this->assertNotNull($quiz->id);
        $this->assertNotNull($student->id);
    }

    public function test_audit_log_viewer_filters_and_paginates(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $student = $this->makeAppUser('student');
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/admin/users/'.$student->id.'/status', ['status' => 'suspended'])->assertOk();
        $this->actingAs($student->fresh(), 'sanctum')->getJson('/api/v1/me')->assertStatus(403);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/audit-logs?action=admin.user_status_updated&per_page=1')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'admin.user_status_updated')
            ->assertJsonPath('data.0.actor.id', $admin->id);
    }
}
