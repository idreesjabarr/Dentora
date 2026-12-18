<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Post;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    public function test_guest_cannot_access_dashboard(): void
    {
        $this->getJson('/api/v1/dashboard')->assertStatus(401);
    }

    public function test_student_dashboard_exposes_only_student_panel(): void
    {
        $student = $this->makeAppUser('student');

        $response = $this->actingAs($student, 'sanctum')->getJson('/api/v1/dashboard');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure(['data' => ['user', 'notifications', 'panels' => ['student' => ['enrolledCourses', 'recentQuizResults', 'communityActivity']]]])
            ->assertJsonMissingPath('data.panels.admin')
            ->assertJsonMissingPath('data.panels.instructor')
            ->assertJsonMissingPath('data.panels.professional');

        $this->asGuest()->getJson('/api/v1/admin/overview')->assertStatus(401);
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/overview')->assertStatus(403);
    }

    public function test_dentist_dashboard_includes_professional_panel_and_published_courses(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $course = Course::create([
            'instructor_id' => $instructor->id,
            'title' => 'Endodontic basics',
            'slug' => 'endodontic-basics',
            'status' => Course::STATUS_PUBLISHED,
            'published_at' => now(),
        ]);

        $dentist = $this->makeAppUser('dentist');

        $this->actingAs($dentist, 'sanctum')->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('data.panels.professional.availableCourses.0.slug', $course->slug)
            ->assertJsonMissingPath('data.panels.admin');
    }

    public function test_instructor_dashboard_includes_instructor_stats_and_quizzes(): void
    {
        $instructor = $this->makeAppUser('instructor');

        $this->actingAs($instructor, 'sanctum')->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonStructure(['data' => ['panels' => ['instructor' => ['stats' => ['courses', 'publishedCourses', 'students', 'quizzes'], 'courses', 'quizzes']]]])
            ->assertJsonMissingPath('data.panels.admin');
    }

    public function test_administrator_dashboard_includes_platform_overview_and_audit(): void
    {
        $admin = $this->makeAppUser('dentist', 'admin');
        $student = $this->makeAppUser('student');
        Post::create(['user_id' => $student->id, 'body' => 'Hello community', 'status' => Post::STATUS_PUBLISHED]);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonStructure(['data' => ['panels' => ['admin' => [
                'users' => ['total', 'active', 'suspended'],
                'roles', 'verification', 'academy', 'quizzes', 'moderation', 'recent_audit',
            ]]]])
            ->assertJsonPath('data.panels.admin.moderation.posts', 1)
            ->assertJsonPath('data.panels.admin.users.total', 2);
    }

    public function test_suspended_user_is_blocked_from_authenticated_endpoints(): void
    {
        $student = $this->makeAppUser('student');
        $student->update(['status' => 'suspended']);

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/dashboard')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
    }
}
