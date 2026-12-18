<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseLibraryTest extends TestCase
{
    use ClinicalFixtures;

    public function test_guests_see_only_published_cases_with_pagination(): void
    {
        $author = $this->makeAppUser('dentist');
        $this->makePublishedCase($author);
        $this->makePublishedCase($author, ['title_en' => 'Second published case']);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT, 'title_en' => 'Hidden draft']);
        $this->makeSubmittedCase($author, ['title_en' => 'Pending submission']);

        $response = $this->getJson('/api/v1/cases?per_page=1&page=2')->assertOk();

        $response->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 2);
        $this->assertCount(1, $response->json('data'));

        $titles = collect($this->getJson('/api/v1/cases')->assertOk()->json('data'))->pluck('title')->all();
        $this->assertNotContains('Hidden draft', $titles);
        $this->assertNotContains('Pending submission', $titles);
    }

    public function test_case_library_search_and_filters(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('instructor');

        $endo = $this->makePublishedCase($author, [
            'title_en' => 'Four canal molar management',
            'diagnosis' => 'Irreversible pulpitis',
            'keywords' => 'obturation, apex locator',
            'difficulty' => 'advanced',
            'language' => 'en',
            'specialty_id' => $this->specialty('endodontics')->id,
        ]);
        $perio = $this->makePublishedCase($other, [
            'title_en' => 'Non-surgical periodontal management',
            'diagnosis' => 'Stage III periodontitis',
            'keywords' => 'scaling, root planing',
            'difficulty' => 'beginner',
            'language' => 'ar',
            'specialty_id' => $this->specialty('periodontics')->id,
            'title_ar' => 'علاج اللثة غير الجراحي',
            'summary_en' => 'A periodontal educational report.',
        ]);

        // Search by title keyword.
        $this->getJson('/api/v1/cases?q=canal')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $endo->id);
        // Search by diagnosis term.
        $this->getJson('/api/v1/cases?q=periodontitis')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $perio->id);
        // Search by author name.
        $this->getJson('/api/v1/cases?q='.urlencode($author->name))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $endo->id);
        // Search by clinical keyword.
        $this->getJson('/api/v1/cases?q=apex')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $endo->id);
        // Filters.
        $this->getJson('/api/v1/cases?specialty=periodontics')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $perio->id);
        $this->getJson('/api/v1/cases?difficulty=advanced')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $endo->id);
        $this->getJson('/api/v1/cases?language=ar')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $perio->id);
        $this->getJson('/api/v1/cases?category=case-report')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/cases?tag=implant')->assertOk()->assertJsonCount(0, 'data');

        // Published filter for unauthorized users cannot see drafts.
        $this->getJson('/api/v1/cases?status=draft')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_featured_popular_and_recent_use_real_data(): void
    {
        $author = $this->makeAppUser('dentist');
        $featured = $this->makePublishedCase($author, ['is_featured' => true, 'title_en' => 'Featured case']);
        $viewed = $this->makePublishedCase($author, ['views_count' => 42, 'title_en' => 'Popular case']);
        $recent = $this->makePublishedCase($author, ['published_at' => now()->subDays(3), 'title_en' => 'Recent case']);

        $this->getJson('/api/v1/cases/featured')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $featured->id);
        $this->getJson('/api/v1/cases/popular')->assertOk()->assertJsonPath('data.0.id', $viewed->id);
        $this->getJson('/api/v1/cases/recent')->assertOk()->assertJsonCount(3, 'data');
        $this->assertSame($recent->id, collect($this->getJson('/api/v1/cases/recent')->json('data'))->last()['id']);
    }

    public function test_specialties_categories_and_tags_listing(): void
    {
        $author = $this->makeAppUser('dentist');
        $this->makePublishedCase($author);
        $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        $specialties = $this->getJson('/api/v1/cases/specialties')->assertOk()->json('data');
        $this->assertCount(14, $specialties);
        $endo = collect($specialties)->firstWhere('slug', 'endodontics');
        $this->assertSame(1, $endo['casesCount']);

        $this->getJson('/api/v1/cases/categories')->assertOk()->assertJsonCount(4, 'data');
        $tags = $this->getJson('/api/v1/cases/tags')->assertOk()->json('data');
        $this->assertNotEmpty($tags);
    }

    public function test_case_detail_visibility_and_structure(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('dentist');
        $published = $this->makePublishedCase($author);
        $draft = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        $detail = $this->getJson('/api/v1/cases/'.$published->id)->assertOk()
            ->json('data');
        $this->assertSame($published->id, $detail['id']);
        $this->assertStringContainsString('Access cavity', $detail['steps'][0]['title']);
        $this->assertSame('Symptomatic irreversible pulpitis with symptomatic apical periodontitis', $detail['diagnostics']['final_diagnosis']);
        $this->assertCount(2, $detail['learningPoints']);
        $this->assertArrayNotHasKey('consent', $detail['permissions']);

        // Unpublished cases are hidden from guests and other users.
        $this->getJson('/api/v1/cases/'.$draft->id)->assertStatus(404);
        $this->actingAs($other, 'sanctum')->getJson('/api/v1/cases/'.$draft->id)->assertStatus(404);
        // The author can open their own draft.
        $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/'.$draft->id)->assertOk()
            ->assertJsonPath('data.permissions.canEdit', true);
    }

    public function test_views_are_tracked_and_deduplicated(): void
    {
        $author = $this->makeAppUser('dentist');
        $case = $this->makePublishedCase($author);

        $this->postJson('/api/v1/cases/'.$case->id.'/view')->assertOk()->assertJsonPath('data.viewsCount', 1);
        $this->postJson('/api/v1/cases/'.$case->id.'/view')->assertOk()->assertJsonPath('data.viewsCount', 1);

        $reader = $this->makeAppUser('student');
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/view')->assertOk()->assertJsonPath('data.viewsCount', 2);
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/view')->assertOk()->assertJsonPath('data.viewsCount', 2);

        $this->assertDatabaseCount('clinical_case_view_events', 2);
        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id, 'views_count' => 2]);
    }

    public function test_bookmarks_save_list_filter_and_remove(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $endo = $this->makePublishedCase($author, ['title_en' => 'Endodontic saved case']);
        $perio = $this->makePublishedCase($author, [
            'title_en' => 'Periodontal saved case',
            'specialty_id' => $this->specialty('periodontics')->id,
        ]);
        $draft = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$endo->id.'/bookmark')->assertOk()
            ->assertJsonPath('data.bookmarked', true)->assertJsonPath('data.bookmarksCount', 1);
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$perio->id.'/bookmark')->assertOk();

        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/me/bookmarks')->assertOk()
            ->assertJsonPath('meta.total', 2);
        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/me/bookmarks?specialty=endodontics')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $endo->id);
        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/me/bookmarks?q=periodontal')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $perio->id);

        // Cannot bookmark a draft.
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$draft->id.'/bookmark')->assertStatus(403);

        $this->actingAs($reader, 'sanctum')->deleteJson('/api/v1/cases/'.$endo->id.'/bookmark')->assertOk()
            ->assertJsonPath('data.bookmarked', false);
        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/me/bookmarks')->assertOk()->assertJsonPath('meta.total', 1);
        $this->assertDatabaseHas('clinical_cases', ['id' => $endo->id, 'bookmarks_count' => 0]);
    }

    public function test_recently_viewed_requires_authentication_and_returns_articles(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $case = $this->makePublishedCase($author);

        $this->getJson('/api/v1/cases/me/recently-viewed')->assertStatus(401);
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/view')->assertOk();
        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/me/recently-viewed')->assertOk()
            ->assertJsonPath('data.0.id', $case->id);
    }
}
