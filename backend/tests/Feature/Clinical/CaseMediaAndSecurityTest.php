<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseImage;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseMediaAndSecurityTest extends TestCase
{
    use ClinicalFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function upload(User $author, ClinicalCase $case, ?UploadedFile $file = null): int
    {
        return $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => $file ?? UploadedFile::fake()->image('intraoral.jpg', 640, 480),
            'media_type' => 'intraoral_photo',
            'caption' => 'Clinical photograph',
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
    }

    public function test_published_case_images_are_served_to_guests_but_private_for_drafts(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('dentist');

        $published = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $imageId = $this->upload($author, $published);
        $published->update(['status' => ClinicalCase::STATUS_PUBLISHED, 'published_at' => now()]);
        $this->asGuest();

        $this->get('/api/v1/cases/'.$published->id.'/images/'.$imageId.'/file')->assertOk();
        $this->get('/api/v1/cases/'.$published->id.'/images/'.$imageId.'/thumbnail')->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg');

        // Draft media is private to the author/authorized reviewers.
        $draft = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $draftImage = $this->upload($author, $draft);

        $this->asGuest()->getJson('/api/v1/cases/'.$draft->id.'/images/'.$draftImage.'/file')->assertStatus(404);
        $this->actingAs($other, 'sanctum')->getJson('/api/v1/cases/'.$draft->id.'/images/'.$draftImage.'/file')->assertStatus(404);
        $this->actingAs($author, 'sanctum')->get('/api/v1/cases/'.$draft->id.'/images/'.$draftImage.'/file')->assertOk();
    }

    public function test_image_from_another_case_cannot_be_requested_through_wrong_case(): void
    {
        $author = $this->makeAppUser('dentist');
        $caseA = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $caseB = $this->makePublishedCase($author);
        $imageA = $this->upload($author, $caseA);
        $caseA->update(['status' => ClinicalCase::STATUS_PUBLISHED, 'published_at' => now()]);

        $this->getJson('/api/v1/cases/'.$caseB->id.'/images/'.$imageA.'/file')->assertStatus(404);
    }

    public function test_upload_rejects_invalid_mime_disguised_files_and_oversized_uploads(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        // PHP payload disguised with an image extension.
        $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->createWithContent('shell.jpg', '<?php echo "pwn"; ?>'),
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // Non-image MIME.
        $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->create('document.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // SVG / executable MIME rejected.
        $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->create('vector.svg', 10, 'image/svg+xml'),
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // Oversized (> 8 MB).
        $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->image('huge.jpg', 600, 600)->size(9000),
        ], ['Accept' => 'application/json'])->assertStatus(422);

        $this->assertDatabaseCount('clinical_case_images', 0);
    }

    public function test_uploaded_file_is_re_encoded_and_stored_under_a_random_private_name(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $original = UploadedFile::fake()->image('patient_record_12345.jpg', 1000, 700);
        $originalBytes = file_get_contents($original->getRealPath());

        $imageId = $this->upload($author, $case, $original);
        $image = ClinicalCaseImage::findOrFail($imageId);
        $stored = Storage::disk('local')->get($image->path);

        $this->assertNotSame($originalBytes, $stored, 'Stored image should be re-encoded from pixels.');
        $this->assertStringNotContainsString('patient_record', $image->path);
        $this->assertSame(1000, $image->width);
        $this->assertSame(700, $image->height);
        $this->assertGreaterThan(0, $image->size_bytes);
        $this->assertSame('image/jpeg', $image->mime);

        // Thumbnail is bounded.
        $thumb = Storage::disk('local')->get($image->thumbnail_path);
        $thumbInfo = getimagesizefromstring($thumb);
        $this->assertLessThanOrEqual(900, $thumbInfo[0]);
        $this->assertLessThanOrEqual(900, $thumbInfo[1]);
    }

    public function test_admin_can_remove_media_and_files_become_unreachable(): void
    {
        $author = $this->makeAppUser('dentist');
        $admin = $this->makeAppUser('instructor', 'admin');
        $admin->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);
        $admin = $admin->fresh();

        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $imageId = $this->upload($author, $case);
        $case->update(['status' => ClinicalCase::STATUS_PUBLISHED, 'published_at' => now()]);
        $image = ClinicalCaseImage::findOrFail($imageId);

        // Authors and other roles cannot access the admin media tools.
        $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/admin/media')->assertStatus(403);

        $listed = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/media?case_id='.$case->id)->assertOk();
        $this->assertSame(1, $listed->json('meta.total'));

        $this->actingAs($admin, 'sanctum')->deleteJson('/api/v1/cases/admin/media/'.$imageId, [
            'reason' => 'Identifiable patient detail visible.',
        ])->assertOk()->assertJsonPath('data.status', 'removed');

        Storage::disk('local')->assertMissing($image->path);
        Storage::disk('local')->assertMissing($image->thumbnail_path);
        $this->getJson('/api/v1/cases/'.$case->id.'/images/'.$imageId.'/file')->assertStatus(404);
        $this->assertDatabaseHas('moderation_actions', ['action' => 'case_image_removed', 'target_id' => $imageId]);
        $this->assertDatabaseMissing('clinical_case_images', ['id' => $imageId, 'caption' => 'Clinical photograph']);
    }

    public function test_students_and_dentists_cannot_access_admin_clinical_endpoints(): void
    {
        $student = $this->makeAppUser('student');
        $dentist = $this->makeAppUser('dentist');

        foreach (['/api/v1/cases/admin/stats', '/api/v1/cases/admin/cases', '/api/v1/cases/admin/media', '/api/v1/cases/admin/settings', '/api/v1/cases/admin/specialties'] as $path) {
            $this->actingAs($student, 'sanctum')->getJson($path)->assertStatus(403);
            $this->actingAs($dentist, 'sanctum')->getJson($path)->assertStatus(403);
        }
        $this->actingAs($dentist, 'sanctum')->postJson('/api/v1/cases/admin/specialties', ['name_en' => 'Hacked'])->assertStatus(403);
        $this->actingAs($dentist, 'sanctum')->patchJson('/api/v1/cases/admin/settings', ['allow_student_authoring' => true])->assertStatus(403);
    }

    public function test_comment_rate_limit_and_xss_sanitisation(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $case = $this->makePublishedCase($author);

        $first = $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', [
            'body' => '<script>alert(1)</script>Great educational case <b>bold</b>',
        ])->assertCreated();
        $this->assertStringNotContainsString('<script', $first->json('data.body'));
        $this->assertStringNotContainsString('<b>', $first->json('data.body'));
        $this->assertStringContainsString('Great educational case', $first->json('data.body'));

        // 19 more comments succeed; the 21st request in the minute is throttled.
        for ($i = 0; $i < 19; $i++) {
            $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', ['body' => 'Comment '.$i])->assertCreated();
        }
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', ['body' => 'One too many'])
            ->assertStatus(429);
    }

    public function test_privilege_escalation_attempts_through_authoring_endpoints(): void
    {
        $student = $this->makeAppUser('student');
        $dentist = $this->makeAppUser('dentist');
        $case = $this->makePublishedCase($dentist);

        // Student tries to submit directly into review states.
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/manage', [
            'title_en' => 'Escalation attempt',
            'status' => 'published',
        ])->assertStatus(403);

        $this->actingAs($dentist, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertStatus(403);
        $this->actingAs($dentist, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, ['status' => 'published', 'is_featured' => true])->assertStatus(403);
        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id, 'status' => 'published', 'is_featured' => false]);
    }
}
