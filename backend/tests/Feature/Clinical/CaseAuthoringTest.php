<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseImage;
use App\Models\ClinicalTag;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseAuthoringTest extends TestCase
{
    use ClinicalFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    public function test_students_cannot_author_unless_enabled_and_dentists_can(): void
    {
        $student = $this->makeAppUser('student');
        $dentist = $this->makeAppUser('dentist');
        $instructor = $this->makeAppUser('instructor');

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/manage', ['title_en' => 'Student case'])->assertStatus(403);

        $dentistCase = $this->actingAs($dentist, 'sanctum')->postJson('/api/v1/cases/manage', [
            'title_en' => 'Dentist draft',
            'specialty_id' => $this->specialty()->id,
            'difficulty' => 'beginner',
        ])->assertCreated();

        $this->assertSame('draft', $dentistCase->json('data.status'));
        $this->assertSame($dentist->id, (int) $dentistCase->json('data.author.id'));

        $this->actingAs($instructor, 'sanctum')->postJson('/api/v1/cases/manage', ['title_en' => 'Instructor draft'])->assertCreated();
    }

    public function test_create_update_sanitizes_rich_text_and_ignores_mass_assignment(): void
    {
        $author = $this->makeAppUser('dentist');
        $tag = ClinicalTag::where('slug', 'root-canal')->firstOrFail();

        $created = $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage', [
            'title_en' => '<b>My</b> case',
            'language' => 'en',
            'tag_ids' => [$tag->id],
            'status' => 'published',
            'is_featured' => true,
            'author_id' => 999,
        ])->assertCreated();

        $id = $created->json('data.id');
        $this->assertSame('My case', $created->json('data.title'));
        $this->assertSame('draft', $created->json('data.status'));
        $this->assertFalse($created->json('data.isFeatured'));
        $this->assertSame($author->id, (int) $created->json('data.author.id'));
        $this->assertSame([$tag->slug], collect($created->json('data.tags'))->pluck('slug')->all());

        $payload = [
            'overview' => '<p>Valid paragraph</p><script>alert("xss")</script><img src=x onerror="alert(1)"><a href="javascript:alert(1)">bad</a><a href="https://example.org">good</a>',
            'chief_complaint' => '<p>Pain</p><iframe src="https://evil.test"></iframe>',
            'history' => '<p onmouseover="x()">History</p>',
            'examination' => ['extraoral' => '<p>Normal</p><script>bad()</script>'],
            'diagnostics' => [
                'clinical_findings' => '<p>Findings</p>',
                'differential' => ['<b>Option A</b>', '<script>x</script>Option B'],
                'final_diagnosis' => 'Diagnosis',
            ],
            'learning_points' => ['<script>alert(2)</script>Keep records anonymous'],
            'references' => [['label' => 'Ref', 'citation' => 'A textbook', 'url' => 'javascript:alert(3)']],
            'consent_confirmed' => true,
            'status' => 'published',
            'is_featured' => true,
        ];

        $response = $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$id, $payload)->assertOk();
        $data = $response->json('data');

        $this->assertStringNotContainsString('<script', $data['overview']);
        $this->assertStringNotContainsString('onerror', $data['overview']);
        $this->assertStringNotContainsString('javascript:', $data['overview']);
        $this->assertStringContainsString('https://example.org', $data['overview']);
        $this->assertStringNotContainsString('iframe', $data['chiefComplaint']);
        $this->assertStringNotContainsString('onmouseover', $data['history']);
        $this->assertStringNotContainsString('script', $data['examination']['extraoral']);
        $this->assertSame(['Option A', 'Option B'], $data['diagnostics']['differential']);
        $this->assertSame(['Keep records anonymous'], $data['learningPoints']);
        $this->assertNull($data['references'][0]['url']);
        $this->assertTrue($data['consentConfirmed']);
        $this->assertNotNull($data['consentConfirmedAt']);
        // Author cannot force publication or featured state through mass assignment.
        $this->assertSame('draft', $data['status']);
        $this->assertFalse($data['isFeatured']);
    }

    public function test_ownership_is_enforced_on_edit_delete_and_media(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, ['title_en' => 'Hijack'])->assertStatus(403);
        $this->actingAs($other, 'sanctum')->deleteJson('/api/v1/cases/manage/'.$case->id)->assertStatus(403);
        $this->actingAs($other, 'sanctum')->getJson('/api/v1/cases/manage/'.$case->id)->assertStatus(404);
        $this->actingAs($other, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->image('intraoral.jpg', 400, 300),
        ], ['Accept' => 'application/json'])->assertStatus(403);

        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, ['title_en' => 'Updated by owner'])->assertOk();
        $this->actingAs($author, 'sanctum')->deleteJson('/api/v1/cases/manage/'.$case->id)->assertOk();
        $this->assertDatabaseMissing('clinical_cases', ['id' => $case->id]);
    }

    public function test_submitted_case_is_locked_for_editing_and_revision_reopens_it(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeSubmittedCase($author);

        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, ['title_en' => 'Edit after submission'])->assertStatus(403);

        $case->update(['status' => ClinicalCase::STATUS_REVISION_REQUESTED]);
        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, ['title_en' => 'Edited after revision'])->assertOk()
            ->assertJsonPath('data.title', 'Edited after revision');
    }

    public function test_submission_validation_requires_consent_and_sections(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, [
            'status' => ClinicalCase::STATUS_DRAFT,
            'consent_confirmed' => false,
            'consent_confirmed_at' => null,
            'overview' => null,
            'learning_points' => [],
        ]);

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['consent_confirmed', 'sections']);

        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id, 'status' => 'draft']);
    }

    public function test_author_can_save_draft_resume_and_submit_for_review(): void
    {
        $author = $this->makeAppUser('dentist');
        $this->makeAppUser('instructor', null, ['specialisation' => 'Endodontics']);
        $case = $this->makeCase($author, [
            'status' => ClinicalCase::STATUS_DRAFT,
            'submitted_at' => null,
            'approved_at' => null,
        ]);

        $draft = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/manage/'.$case->id)->assertOk()->json('data');
        $this->assertSame('Endodontic management of a mandibular first molar with four canals', $draft['title']);
        $this->assertTrue($draft['permissions']['canSubmit']);
        $this->assertTrue($draft['permissions']['canManageMedia']);

        $submitted = $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertOk();
        $this->assertSame('submitted', $submitted->json('data.status'));
        $this->assertNotNull($submitted->json('data.submittedAt'));
        $this->assertDatabaseHas('clinical_case_reviews', ['clinical_case_id' => $case->id, 'action' => 'submitted', 'to_status' => 'submitted']);

        // Author cannot submit twice or publish.
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertStatus(403);

        // Notifications were queued for reviewers.
        $this->assertGreaterThanOrEqual(1, DB::table('notifications')->count());
    }

    public function test_specialty_specific_required_sections_are_enforced(): void
    {
        $author = $this->makeAppUser('dentist');
        $specialty = $this->specialty('oral-surgery');
        $specialty->update(['required_sections' => ['overview', 'procedure']]);

        $case = $this->makeCase($author, [
            'status' => ClinicalCase::STATUS_DRAFT,
            'specialty_id' => $specialty->id,
            '_no_step' => true,
        ]);
        $case->steps()->delete();

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')
            ->assertStatus(422)->assertJsonValidationErrors(['sections']);
    }

    public function test_procedure_steps_crud_and_reordering(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT, '_no_step' => true]);
        $case->steps()->delete();

        $stepA = $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/steps', [
            'title' => 'Anesthesia',
            'description' => '<p>Administer local anesthesia.</p><script>x</script>',
        ])->assertCreated();
        $stepB = $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/steps', [
            'title' => 'Isolation',
        ])->assertCreated();

        $this->assertSame('Anesthesia', $stepA->json('data.title'));
        $this->assertStringNotContainsString('<script', $stepA->json('data.description'));

        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id.'/steps/'.$stepA->json('data.id'), [
            'title' => 'Local anesthesia',
        ])->assertOk()->assertJsonPath('data.title', 'Local anesthesia');

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/steps/reorder', [
            'step_ids' => [$stepB->json('data.id'), $stepA->json('data.id')],
        ])->assertOk();

        $detail = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/manage/'.$case->id)->json('data');
        $this->assertSame(['Isolation', 'Local anesthesia'], collect($detail['steps'])->pluck('title')->all());

        // Step from another case is rejected.
        $other = $this->makeCase($author, ['_no_step' => true]);
        $this->actingAs($author, 'sanctum')->deleteJson('/api/v1/cases/manage/'.$case->id.'/steps/'.($detail['steps'][0]['id'] + 999))->assertStatus(404);
    }

    public function test_image_upload_gallery_ordering_and_removal(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT, '_no_step' => true]);
        $step = $case->steps()->create(['title' => 'Obturation', 'position' => 1]);

        $upload = $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->image('patient_name_ali.jpg', 800, 600),
            'media_type' => 'periapical_radiograph',
            'caption' => 'Pre-operative radiograph',
            'description' => 'Shows the mesial root anatomy',
            'stage' => 'pre-operative',
            'step_id' => $step->id,
        ], ['Accept' => 'application/json'])->assertCreated();

        $imageId = $upload->json('data.id');
        $image = ClinicalCaseImage::findOrFail($imageId);
        $this->assertSame('periapical_radiograph', $image->media_type);
        $this->assertSame('pre-operative', $image->stage);
        $this->assertSame($step->id, $image->step_id);
        $this->assertSame(800, $image->width);
        $this->assertSame(600, $image->height);
        $this->assertStringNotContainsString('patient_name_ali', $image->path);
        $this->assertMatchesRegularExpression('#^clinical/'.$case->id.'/[0-9a-f-]{36}\.jpg$#', $image->path);
        Storage::disk('local')->assertExists($image->path);
        Storage::disk('local')->assertExists($image->thumbnail_path);

        // Updating metadata.
        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id.'/images/'.$imageId, [
            'caption' => 'Updated caption',
            'stage' => 'intra-operative',
        ])->assertOk()->assertJsonPath('data.caption', 'Updated caption');

        // A second image, then reorder.
        $second = $this->actingAs($author, 'sanctum')->post('/api/v1/cases/manage/'.$case->id.'/images', [
            'image' => UploadedFile::fake()->image('second.png', 500, 400),
            'media_type' => 'intraoral_photo',
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/images/reorder', [
            'ids' => [$second->json('data.id'), $imageId],
        ])->assertOk();

        $detail = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/manage/'.$case->id)->json('data');
        $this->assertSame([$second->json('data.id'), $imageId], collect($detail['images'])->pluck('id')->all());
        $this->assertSame($imageId, $detail['steps'][0]['imageIds'][0]);

        // Reorder must include every image.
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/images/reorder', [
            'ids' => [$imageId],
        ])->assertStatus(422);

        // Delete removes files.
        $this->actingAs($author, 'sanctum')->deleteJson('/api/v1/cases/manage/'.$case->id.'/images/'.$imageId)->assertOk();
        Storage::disk('local')->assertMissing($image->path);
        $this->assertDatabaseMissing('clinical_case_images', ['id' => $imageId]);
    }

    public function test_author_can_archive_and_restore_a_case(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makePublishedCase($author);

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/archive')->assertOk()
            ->assertJsonPath('data.status', 'archived');
        $this->asGuest()->getJson('/api/v1/cases/'.$case->id)->assertStatus(404);

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/restore')->assertOk()
            ->assertJsonPath('data.status', 'draft');
    }

    public function test_my_submissions_list_and_stats(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('dentist');
        $this->makePublishedCase($author);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $this->makeCase($other, ['status' => ClinicalCase::STATUS_DRAFT]);

        $mine = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/me/submissions')->assertOk();
        $this->assertSame(2, $mine->json('meta.total'));

        $stats = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/me/stats')->assertOk()->json('data');
        $this->assertSame(2, $stats['total']);
        $this->assertSame(1, $stats['published']);
        $this->assertSame(1, $stats['drafts']);
    }
}
