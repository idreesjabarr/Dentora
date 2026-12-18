<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseAdminTest extends TestCase
{
    use ClinicalFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function admin(): User
    {
        $user = $this->makeAppUser('instructor', 'admin');
        $user->roles()->sync([Role::where('slug', 'admin')->firstOrFail()->id]);

        return $user->fresh();
    }

    public function test_specialty_management_crud_activation_ordering_and_safe_delete(): void
    {
        $admin = $this->admin();
        $author = $this->makeAppUser('dentist');

        $created = $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/specialties', [
            'name_en' => 'Sleep Dentistry',
            'name_ku' => 'ددانپزیشکی خەو',
            'name_ar' => 'طب أسنان النوم',
            'description_en' => 'Sleep related dental care.',
            'required_sections' => ['overview', 'diagnostics'],
        ])->assertCreated();
        $id = $created->json('data.id');
        $this->assertSame('sleep-dentistry', $created->json('data.slug'));
        $this->assertSame('Sleep Dentistry', $created->json('data.labels.en'));

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/cases/admin/specialties/'.$id, [
            'name_en' => 'Dental Sleep Medicine',
            'is_active' => false,
        ])->assertOk()->assertJsonPath('data.isActive', false);

        // Deactivated specialties disappear from the public list.
        $public = collect($this->getJson('/api/v1/cases/specialties')->json('data'))->pluck('slug')->all();
        $this->assertNotContains('sleep-dentistry', $public);

        // Reordering.
        $all = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/specialties')->assertOk()->json('data');
        $ids = collect($all)->pluck('id')->all();
        $reversed = array_reverse($ids);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/specialties/reorder', ['ids' => $reversed])->assertOk();
        $this->assertSame($reversed[0], $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/specialties')->json('data.0.id'));

        // A specialty in use cannot be deleted.
        $endo = $this->specialty('endodontics');
        $this->makePublishedCase($author, ['specialty_id' => $endo->id]);
        $this->actingAs($admin, 'sanctum')->deleteJson('/api/v1/cases/admin/specialties/'.$endo->id)->assertStatus(422);

        // An unused specialty can be deleted.
        $this->actingAs($admin, 'sanctum')->deleteJson('/api/v1/cases/admin/specialties/'.$id)->assertOk();
        $this->assertDatabaseMissing('clinical_specialties', ['id' => $id]);
    }

    public function test_category_and_tag_management_with_duplicate_prevention(): void
    {
        $admin = $this->admin();

        $category = $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/categories', [
            'name_en' => 'Case Series',
            'name_ar' => 'سلسلة حالات',
        ])->assertCreated();
        $this->assertSame('case-series', $category->json('data.slug'));
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/cases/admin/categories/'.$category->json('data.id'), [
            'name_en' => 'Clinical Case Series',
            'is_active' => false,
        ])->assertOk();

        // Duplicate slug rejected.
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/categories', [
            'name_en' => 'Duplicate',
            'slug' => 'case-series',
        ])->assertStatus(422);

        // Tags: create, duplicate prevention, update, delete detaches.
        $tag = $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/tags', [
            'name_en' => 'Apex Locator',
            'name_ar' => 'محدد القمة',
        ])->assertCreated();
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/tags', ['name_en' => 'apex locator'])->assertStatus(422);

        $tagId = $tag->json('data.id');
        $author = $this->makeAppUser('dentist');
        $case = $this->makePublishedCase($author);
        $case->tags()->sync([$tagId]);

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/cases/admin/tags/'.$tagId, ['name_en' => 'Electronic apex locator'])->assertOk();
        $this->actingAs($admin, 'sanctum')->deleteJson('/api/v1/cases/admin/tags/'.$tagId)->assertOk();
        $this->assertDatabaseMissing('clinical_tags', ['id' => $tagId]);
        $this->assertDatabaseMissing('clinical_case_tag', ['clinical_tag_id' => $tagId]);
        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id]);
    }

    public function test_settings_control_student_authoring_and_required_sections(): void
    {
        $admin = $this->admin();
        $student = $this->makeAppUser('student');

        $settings = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/settings')->assertOk()->json('data');
        $this->assertFalse($settings['allowStudentAuthoring']);
        $this->assertContains('overview', $settings['defaultRequiredSections']);

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/manage', ['title_en' => 'Student work'])->assertStatus(403);

        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/cases/admin/settings', [
            'allow_student_authoring' => true,
            'default_required_sections' => ['overview', 'diagnostics', 'learning_points'],
        ])->assertOk()->assertJsonPath('data.allowStudentAuthoring', true);

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/manage', [
            'title_en' => 'Student educational case',
            'specialty_id' => $this->specialty()->id,
        ])->assertCreated();

        // Turning the setting off again blocks new student cases.
        $this->actingAs($admin, 'sanctum')->patchJson('/api/v1/cases/admin/settings', ['allow_student_authoring' => false])->assertOk();
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/manage', ['title_en' => 'Another case'])->assertStatus(403);
    }

    public function test_admin_case_management_filters_featuring_and_analytics(): void
    {
        $admin = $this->admin();
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('instructor', null, ['specialisation' => 'Periodontics']);

        $published = $this->makePublishedCase($author, ['views_count' => 120, 'is_featured' => false]);
        $this->makePublishedCase($author, ['views_count' => 30, 'specialty_id' => $this->specialty('periodontics')->id]);
        $this->makeSubmittedCase($author);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_REJECTED]);

        // List with filters.
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/cases')->assertOk()->assertJsonPath('meta.total', 4);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/cases?status=published')->assertOk()->assertJsonPath('meta.total', 2);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/cases?specialty=periodontics')->assertOk()->assertJsonPath('meta.total', 1);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/cases?author='.urlencode($author->name))->assertOk()->assertJsonPath('meta.total', 4);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/cases?q=canal')->assertOk()->assertJsonPath('meta.total', 4);

        // Feature only published cases.
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/cases/'.$published->id.'/feature', ['is_featured' => true])->assertOk()
            ->assertJsonPath('data.isFeatured', true);
        $draft = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/cases/admin/cases/'.$draft->id.'/feature', ['is_featured' => true])->assertStatus(422);

        // Analytics reflect real database rows.
        $stats = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/stats')->assertOk()->json('data');
        $this->assertSame(5, $stats['totals']['total']);
        $this->assertSame(2, $stats['totals']['published']);
        $this->assertSame(1, $stats['totals']['pendingSubmissions']);
        $this->assertSame(1, $stats['totals']['rejected']);
        $this->assertSame(150, $stats['totals']['totalViews']);
        $this->assertSame($published->id, $stats['mostViewed'][0]['id']);
        $this->assertSame(120, $stats['mostViewed'][0]['viewsCount']);

        $bySpecialty = collect($stats['bySpecialty'])->keyBy('slug');
        $this->assertSame(1, $bySpecialty['endodontics']['publishedCases']);
        $this->assertSame(1, $bySpecialty['periodontics']['publishedCases']);
        $this->assertCount(6, $stats['publicationActivity']);
        $this->assertCount(6, $stats['submissionTrends']);
        $this->assertNotEmpty($stats['topContributors']);

        // Contributors list includes the author and their counts.
        $contributor = collect($stats['topContributors'])->firstWhere('userId', $author->id);
        $this->assertNotNull($contributor);
        $this->assertSame(5, $contributor['totalCases']);

        // Reviewers list only includes eligible reviewers.
        $reviewers = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/cases/admin/reviewers')->assertOk()->json('data');
        $ids = collect($reviewers)->pluck('id')->all();
        $this->assertContains($admin->id, $ids);
        $this->assertContains($other->id, $ids);
        $this->assertNotContains($author->id, $ids);
    }

    public function test_admin_overview_and_dashboards_include_clinical_data(): void
    {
        $admin = $this->admin();
        $author = $this->makeAppUser('dentist');
        $student = $this->makeAppUser('student');
        $reviewer = $this->makeAppUser('instructor', null, ['specialisation' => 'Endodontics']);

        $published = $this->makePublishedCase($author);
        $this->makeSubmittedCase($author);
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/cases/'.$published->id.'/bookmark')->assertOk();

        $overview = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/overview')->assertOk()->json('data');
        $this->assertSame(1, $overview['clinical']['totals']['published']);
        $this->assertSame(1, $overview['clinical']['totals']['pendingSubmissions']);
        $this->assertArrayHasKey('bySpecialty', $overview['clinical']);

        $studentDash = $this->actingAs($student, 'sanctum')->getJson('/api/v1/dashboard')->assertOk()->json('data');
        $this->assertSame(1, $studentDash['panels']['student']['clinical']['savedCount']);
        $this->assertNotEmpty($studentDash['panels']['student']['clinical']['specialties']);

        $authorDash = $this->actingAs($author, 'sanctum')->getJson('/api/v1/dashboard')->assertOk()->json('data');
        $this->assertSame(2, $authorDash['panels']['professional']['clinical']['myCases']['total']);

        $reviewerDash = $this->actingAs($reviewer, 'sanctum')->getJson('/api/v1/dashboard')->assertOk()->json('data');
        $this->assertSame(1, $reviewerDash['panels']['instructor']['clinical']['review']['pending']);
    }
}
