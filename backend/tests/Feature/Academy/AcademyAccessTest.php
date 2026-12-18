<?php

namespace Tests\Feature\Academy;

use App\Models\Course;
use App\Models\CourseCategory;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AcademyAccessTest extends TestCase
{
    private function createCourse(User $instructor, array $overrides = []): Course
    {
        $response = $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses', array_merge([
            'title' => 'Modern Endodontics',
            'summary' => 'A practical endodontic course',
            'description' => 'Full course description',
            'level' => 'beginner',
            'category_id' => CourseCategory::first()->id,
        ], $overrides))->assertCreated();

        return Course::findOrFail($response->json('data.id'));
    }

    private function addTextLesson(User $instructor, Course $course, string $title = 'Lesson one', ?int $sectionId = null): int
    {
        if ($sectionId === null) {
            $existing = $course->sections()->first();
            if ($existing) {
                $sectionId = $existing->id;
            } else {
                $section = $this->actingAs($instructor, 'sanctum')
                    ->postJson('/api/v1/academy/manage/courses/'.$course->id.'/sections', ['title' => 'Section one'])
                    ->assertCreated();
                $sectionId = $section->json('data.id');
            }
        }

        $lesson = $this->actingAs($instructor, 'sanctum')
            ->postJson('/api/v1/academy/manage/sections/'.$sectionId.'/lessons', [
                'title' => $title,
                'content_type' => 'text',
                'body' => 'Lesson body content',
                'duration_minutes' => 15,
            ])->assertCreated();

        return $lesson->json('data.id');
    }

    public function test_instructor_can_create_course_and_draft_is_not_public(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $course = $this->createCourse($instructor);

        $this->assertSame('draft', $course->status);
        $this->assertSame($instructor->id, $course->instructor_id);

        $this->asGuest()->getJson('/api/v1/academy/courses')->assertOk()->assertJsonPath('meta.total', 0);
        $this->asGuest()->getJson('/api/v1/academy/courses/'.$course->slug)->assertStatus(404);

        $student = $this->makeAppUser('student');
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/courses/'.$course->slug)->assertStatus(404);
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')->assertStatus(403);
    }

    public function test_student_cannot_create_courses_and_cannot_manage_catalogue(): void
    {
        $student = $this->makeAppUser('student');

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/manage/courses', ['title' => 'Nope'])->assertStatus(403);
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/manage/courses')->assertStatus(403);
    }

    public function test_instructor_can_only_manage_own_courses_admin_manages_all(): void
    {
        $owner = $this->makeAppUser('instructor');
        $other = $this->makeAppUser('instructor');
        $admin = $this->makeAppUser('dentist', 'admin');

        $course = $this->createCourse($owner);

        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/academy/manage/courses/'.$course->id, ['title' => 'Hijacked'])->assertStatus(403);
        $this->actingAs($other, 'sanctum')->deleteJson('/api/v1/academy/manage/courses/'.$course->id)->assertStatus(403);
        $this->actingAs($other, 'sanctum')->getJson('/api/v1/academy/manage/courses')->assertOk()->assertJsonPath('meta.total', 0);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/academy/manage/courses')->assertOk()->assertJsonPath('meta.total', 1);
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/academy/manage/courses/'.$course->id, ['title' => 'Admin edited title'])->assertOk();
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/publish')->assertStatus(422);

        $this->addTextLesson($owner, $course);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'published');

        $this->asGuest()->getJson('/api/v1/academy/courses')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', $course->slug);
        $this->asGuest()->getJson('/api/v1/academy/courses/'.$course->slug)->assertOk()
            ->assertJsonPath('data.sections.0.lessons.0.locked', true)
            ->assertJsonMissingPath('data.sections.0.lessons.0.body');
    }

    public function test_student_enrollment_progress_and_lesson_content_protection(): void
    {
        Storage::fake('public');
        Storage::fake('local');

        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        $course = $this->createCourse($instructor);
        $lessonId = $this->addTextLesson($instructor, $course);
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/publish')->assertOk();

        // Not enrolled: lesson content locked and direct lesson access denied.
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/courses/'.$course->slug)->assertOk()
            ->assertJsonPath('data.sections.0.lessons.0.locked', true)
            ->assertJsonMissingPath('data.sections.0.lessons.0.body');
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/lessons/'.$lessonId)->assertStatus(403);

        // Enroll.
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')
            ->assertOk()
            ->assertJsonPath('data.isEnrolled', true)
            ->assertJsonPath('data.progress.totalLessons', 1);

        $this->assertDatabaseHas('course_enrollments', ['course_id' => $course->id, 'user_id' => $student->id, 'status' => 'active']);

        // Enrolled: content unlocked.
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/lessons/'.$lessonId)->assertOk()
            ->assertJsonPath('data.body', 'Lesson body content');

        // Complete lesson.
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/lessons/'.$lessonId.'/complete')
            ->assertOk()
            ->assertJsonPath('data.progress.percent', 100);

        $this->assertDatabaseHas('course_enrollments', ['course_id' => $course->id, 'user_id' => $student->id, 'status' => 'completed']);
        $this->assertDatabaseHas('lesson_progress', ['lesson_id' => $lessonId, 'user_id' => $student->id]);

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/academy/my/courses')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.progress.percent', 100);

        // Uncomplete.
        $this->actingAs($student, 'sanctum')->deleteJson('/api/v1/academy/lessons/'.$lessonId.'/complete')
            ->assertOk()
            ->assertJsonPath('data.progress.percent', 0);
        $this->assertDatabaseHas('course_enrollments', ['course_id' => $course->id, 'user_id' => $student->id, 'status' => 'active']);
    }

    public function test_downloadable_resource_is_permission_protected(): void
    {
        Storage::fake('public');
        Storage::fake('local');

        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        $other = $this->makeAppUser('student');
        $course = $this->createCourse($instructor);

        $section = $this->actingAs($instructor, 'sanctum')
            ->postJson('/api/v1/academy/manage/courses/'.$course->id.'/sections', ['title' => 'Resources'])
            ->assertCreated();

        $lesson = $this->actingAs($instructor, 'sanctum')->post(
            '/api/v1/academy/manage/sections/'.$section->json('data.id').'/lessons',
            [
                'title' => 'Downloadable guide',
                'content_type' => 'resource',
                'resource' => UploadedFile::fake()->create('endodontic-guide.pdf', 200, 'application/pdf'),
            ],
            ['Accept' => 'application/json']
        )->assertCreated();

        $lessonId = $lesson->json('data.id');
        $this->assertTrue($lesson->json('data.hasResource'));
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/publish')->assertOk();

        // Non-enrolled cannot download.
        $this->actingAs($student, 'sanctum')->get('/api/v1/academy/lessons/'.$lessonId.'/resource', ['Accept' => 'application/json'])->assertStatus(403);

        // Enrolled can download; other student still cannot.
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')->assertOk();
        $this->actingAs($other, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')->assertOk();

        $response = $this->actingAs($student, 'sanctum')->get('/api/v1/academy/lessons/'.$lessonId.'/resource');
        $response->assertOk();
        $this->assertStringContainsString('endodontic-guide', (string) $response->headers->get('content-disposition'));

        // Instructor/manager can always access.
        $this->actingAs($instructor, 'sanctum')->get('/api/v1/academy/lessons/'.$lessonId.'/resource')->assertOk();
    }

    public function test_course_announcement_notifies_enrolled_students(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $student = $this->makeAppUser('student');
        $outsider = $this->makeAppUser('student');
        $course = $this->createCourse($instructor);
        $this->addTextLesson($instructor, $course);
        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/publish')->assertOk();
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/academy/courses/'.$course->slug.'/enroll')->assertOk();

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/courses/'.$course->id.'/announcements', [
            'title' => 'Live session Friday',
            'body' => 'Join us at 7 PM for a case discussion.',
        ])->assertCreated();

        $this->assertSame(2, $student->notifications()->count());
        $this->assertSame(0, $outsider->notifications()->count());

        $notification = $student->notifications()->get()->firstWhere(fn ($n) => $n->data['kind'] === 'announcement');
        $this->assertNotNull($notification);
        $this->assertSame('Live session Friday', $notification->data['params']['title']);
    }

    public function test_lesson_validation_by_content_type_and_upload_rules(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $course = $this->createCourse($instructor);
        $section = $this->actingAs($instructor, 'sanctum')
            ->postJson('/api/v1/academy/manage/courses/'.$course->id.'/sections', ['title' => 'S1'])
            ->assertCreated();

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/sections/'.$section->json('data.id').'/lessons', [
            'title' => 'Empty text lesson', 'content_type' => 'text',
        ])->assertStatus(422)->assertJsonValidationErrors(['body']);

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/sections/'.$section->json('data.id').'/lessons', [
            'title' => 'Bad video', 'content_type' => 'video', 'video_url' => 'javascript:alert(1)',
        ])->assertStatus(422)->assertJsonValidationErrors(['video_url']);

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/academy/manage/sections/'.$section->json('data.id').'/lessons', [
            'title' => 'No image', 'content_type' => 'image',
        ])->assertStatus(422)->assertJsonValidationErrors(['image']);

        $this->actingAs($instructor, 'sanctum')->post('/api/v1/academy/manage/sections/'.$section->json('data.id').'/lessons', [
            'title' => 'Bad file', 'content_type' => 'resource',
            'resource' => UploadedFile::fake()->create('script.exe', 50, 'application/x-msdownload'),
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors(['resource']);
    }

    public function test_lesson_ordering_and_course_deletion_cascade(): void
    {
        $instructor = $this->makeAppUser('instructor');
        $course = $this->createCourse($instructor);
        $first = $this->addTextLesson($instructor, $course, 'First');
        $second = $this->addTextLesson($instructor, $course, 'Second');

        $detail = $this->actingAs($instructor, 'sanctum')->getJson('/api/v1/academy/courses/'.$course->slug)->assertOk();
        $this->assertSame('First', $detail->json('data.sections.0.lessons.0.title'));
        $this->assertSame('Second', $detail->json('data.sections.0.lessons.1.title'));

        $this->actingAs($instructor, 'sanctum')->deleteJson('/api/v1/academy/manage/courses/'.$course->id)->assertOk();
        $this->assertDatabaseMissing('courses', ['id' => $course->id]);
        $this->assertDatabaseMissing('course_lessons', ['id' => $first]);
        $this->assertDatabaseMissing('course_lessons', ['id' => $second]);
    }
}
