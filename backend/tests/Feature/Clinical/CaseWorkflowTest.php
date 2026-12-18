<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseReview;
use App\Models\Role;
use App\Models\User;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseWorkflowTest extends TestCase
{
    use ClinicalFixtures;

    private function instructorWithSpeciality(string $specialisation, string $name = 'Dr Reviewer'): User
    {
        return $this->makeAppUser('instructor', null, ['specialisation' => $specialisation, 'full_name' => $name]);
    }

    public function test_instructor_only_sees_and_reviews_cases_in_their_specialty_or_when_assigned(): void
    {
        $author = $this->makeAppUser('dentist');
        $endoInstructor = $this->instructorWithSpeciality('Endodontics');
        $perioInstructor = $this->instructorWithSpeciality('Periodontics');

        $endoCase = $this->makeSubmittedCase($author, ['specialty_id' => $this->specialty('endodontics')->id]);
        $perioCase = $this->makeSubmittedCase($author, ['specialty_id' => $this->specialty('periodontics')->id]);

        $queue = $this->actingAs($endoInstructor, 'sanctum')->getJson('/api/v1/cases/review')->assertOk();
        $ids = collect($queue->json('data'))->pluck('id')->all();
        $this->assertContains($endoCase->id, $ids);
        $this->assertNotContains($perioCase->id, $ids);

        // Cannot open or act on a case outside their authorized scope.
        $this->actingAs($perioInstructor, 'sanctum')->getJson('/api/v1/cases/review/'.$endoCase->id)->assertStatus(403);
        $this->actingAs($perioInstructor, 'sanctum')->postJson('/api/v1/cases/review/'.$endoCase->id.'/approve')->assertStatus(403);
        $this->actingAs($perioInstructor, 'sanctum')->getJson('/api/v1/cases/review/'.$perioCase->id)->assertOk();
    }

    public function test_admin_can_assign_a_reviewer_and_they_then_see_the_case(): void
    {
        $admin = $this->makeAppUser('instructor', 'admin');
        $admin->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);
        $admin = $admin->fresh();

        $author = $this->makeAppUser('dentist');
        $periodontist = $this->instructorWithSpeciality('Periodontics');
        $case = $this->makeSubmittedCase($author, ['specialty_id' => $this->specialty('endodontics')->id]);

        $this->actingAs($periodontist, 'sanctum')->getJson('/api/v1/cases/review/'.$case->id)->assertStatus(403);

        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/assign', [
            'reviewer_id' => $periodontist->id,
        ])->assertOk();

        $this->assertDatabaseHas('clinical_case_reviewers', ['clinical_case_id' => $case->id, 'reviewer_id' => $periodontist->id]);
        $this->actingAs($periodontist, 'sanctum')->getJson('/api/v1/cases/review/'.$case->id)->assertOk();
        $this->actingAs($periodontist, 'sanctum')->getJson('/api/v1/cases/review?assigned=me')->assertOk()
            ->assertJsonPath('meta.total', 1);

        // Non-admins cannot assign reviewers.
        $this->actingAs($periodontist, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/assign', [
            'reviewer_id' => $periodontist->id,
        ])->assertStatus(403);
    }

    public function test_full_review_workflow_start_request_revision_resubmit_approve_publish(): void
    {
        $author = $this->makeAppUser('dentist');
        $reviewer = $this->instructorWithSpeciality('Endodontics');
        $admin = $this->makeAppUser('dentist', 'admin');
        $admin->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);
        $admin = $admin->fresh();

        $case = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT, 'submitted_at' => null, 'approved_at' => null]);
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertOk();

        // Reviewer starts the review.
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/start')->assertOk()
            ->assertJsonPath('data.status', 'under_review');

        // Requesting revision requires a comment.
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/request-revision', [])->assertStatus(422);
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/request-revision', [
            'comment' => 'Please clarify the radiographic diagnosis.',
        ])->assertOk()->assertJsonPath('data.status', 'revision_requested');

        // Author edits and resubmits.
        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/cases/manage/'.$case->id, [
            'diagnostics' => [
                'clinical_findings' => '<p>Tenderness</p>',
                'radiographic_findings' => '<p>Widened PDL space</p>',
                'final_diagnosis' => 'Symptomatic apical periodontitis',
            ],
        ])->assertOk();
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertOk()
            ->assertJsonPath('data.status', 'submitted');
        $this->assertDatabaseHas('clinical_case_reviews', ['clinical_case_id' => $case->id, 'action' => 'resubmitted']);

        // Reviewer approves but may not publish.
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/start')->assertOk();
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/approve', [
            'comment' => 'Good educational value.',
        ])->assertOk()->assertJsonPath('data.status', 'approved');
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/publish')->assertStatus(403);

        // Admin publishes the approved case.
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/publish')->assertOk()
            ->assertJsonPath('data.status', 'published');
        $this->getJson('/api/v1/cases/'.$case->id)->assertOk();

        // Audit trail contains every transition.
        $actions = ClinicalCaseReview::where('clinical_case_id', $case->id)->pluck('action')->all();
        foreach (['submitted', 'review_started', 'revision_requested', 'resubmitted', 'approved', 'published'] as $expected) {
            $this->assertContains($expected, $actions);
        }

        // Author received notifications about the decisions.
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $author->id]);
    }

    public function test_rejection_requires_reason_and_author_can_resubmit(): void
    {
        $author = $this->makeAppUser('dentist');
        $reviewer = $this->instructorWithSpeciality('Endodontics');
        $case = $this->makeSubmittedCase($author);

        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/reject', [])->assertStatus(422);
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/reject', [
            'reason' => 'Insufficient radiographic documentation.',
        ])->assertOk()->assertJsonPath('data.status', 'rejected');

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/submit')->assertOk()
            ->assertJsonPath('data.status', 'submitted');
    }

    public function test_authors_cannot_review_approve_or_publish_their_own_case(): void
    {
        $instructorAuthor = $this->instructorWithSpeciality('Endodontics');
        $case = $this->makeSubmittedCase($instructorAuthor);

        // Author holds cases.review but is not allowed to review their own case.
        $this->actingAs($instructorAuthor, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/approve')->assertStatus(403);
        $this->actingAs($instructorAuthor, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/reject', ['reason' => 'x'])->assertStatus(403);
        $this->actingAs($instructorAuthor, 'sanctum')->getJson('/api/v1/cases/review/'.$case->id)->assertStatus(403);

        // Even an administrator cannot review or publish a case they authored.
        $adminAuthor = $this->makeAppUser('instructor');
        $adminAuthor->roles()->sync([Role::where('slug', 'super_admin')->firstOrFail()->id]);
        $adminAuthor = $adminAuthor->fresh();
        $ownCase = $this->makeCase($adminAuthor, ['status' => ClinicalCase::STATUS_APPROVED]);
        $this->actingAs($adminAuthor, 'sanctum')->postJson('/api/v1/cases/review/'.$ownCase->id.'/publish')->assertStatus(403);
        $this->assertDatabaseHas('clinical_cases', ['id' => $ownCase->id, 'status' => 'approved']);
    }

    public function test_publish_requires_approved_status_and_publish_permission(): void
    {
        $author = $this->makeAppUser('dentist');
        $reviewer = $this->instructorWithSpeciality('Endodontics');
        $admin = $this->makeAppUser('dentist', 'admin');
        $admin->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);
        $admin = $admin->fresh();

        $submitted = $this->makeSubmittedCase($author);
        // Cannot publish a case that is not approved yet.
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/review/'.$submitted->id.'/publish')->assertStatus(422);

        // Dentists have no publish permission.
        $approved = $this->makeCase($author, ['status' => ClinicalCase::STATUS_APPROVED]);
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/review/'.$approved->id.'/publish')->assertStatus(403);
        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$approved->id.'/publish')->assertStatus(403);

        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/review/'.$approved->id.'/publish')->assertOk();
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/review/'.$approved->id.'/unpublish')->assertOk()
            ->assertJsonPath('data.status', 'approved');
    }

    public function test_internal_notes_are_visible_to_reviewers_only(): void
    {
        $author = $this->makeAppUser('dentist');
        $reviewer = $this->instructorWithSpeciality('Endodontics');
        $case = $this->makeSubmittedCase($author);

        $this->actingAs($reviewer, 'sanctum')->postJson('/api/v1/cases/review/'.$case->id.'/note', [
            'comment' => 'Internal: verify the second radiograph before approval.',
        ])->assertCreated();

        $reviewerHistory = $this->actingAs($reviewer, 'sanctum')->getJson('/api/v1/cases/'.$case->id.'/history')->assertOk()->json('data');
        $this->assertTrue(collect($reviewerHistory)->contains(fn ($row) => $row['action'] === 'internal_note' && $row['isInternal'] === true));

        $authorHistory = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/'.$case->id.'/history')->assertOk()->json('data');
        $this->assertFalse(collect($authorHistory)->contains(fn ($row) => $row['isInternal'] === true));

        // Students and unrelated users cannot fetch history.
        $student = $this->makeAppUser('student');
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/cases/'.$case->id.'/history')->assertStatus(403);
    }

    public function test_review_queue_filters_and_stats_are_scoped(): void
    {
        $author = $this->makeAppUser('dentist');
        $reviewer = $this->instructorWithSpeciality('Endodontics');
        $this->makeSubmittedCase($author);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_UNDER_REVIEW]);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_REJECTED]);

        $pending = $this->actingAs($reviewer, 'sanctum')->getJson('/api/v1/cases/review?status=pending')->assertOk();
        $this->assertSame(2, $pending->json('meta.total'));

        $rejected = $this->actingAs($reviewer, 'sanctum')->getJson('/api/v1/cases/review?status=rejected')->assertOk();
        $this->assertSame(1, $rejected->json('meta.total'));

        $stats = $this->actingAs($reviewer, 'sanctum')->getJson('/api/v1/cases/review/stats')->assertOk()->json('data');
        $this->assertSame(2, $stats['pending']);
        $this->assertSame(1, $stats['rejected']);
        $this->assertFalse($stats['canPublish']);

        $this->actingAs($this->makeAppUser('student'), 'sanctum')->getJson('/api/v1/cases/review')->assertStatus(403);
    }

    public function test_archiving_and_review_page_privacy_declaration(): void
    {
        $author = $this->makeAppUser('dentist');
        $admin = $this->makeAppUser('dentist', 'admin');
        $admin->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);
        $admin = $admin->fresh();
        $case = $this->makeSubmittedCase($author);

        $page = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/review/'.$case->id)->assertOk()->json('data');
        $this->assertTrue($page['consentConfirmed']);
        $this->assertNotNull($page['consentConfirmedAt']);
        $this->assertArrayHasKey('reviewHistory', $page);

        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/manage/'.$case->id.'/archive')->assertOk()
            ->assertJsonPath('data.status', 'archived');
    }
}
