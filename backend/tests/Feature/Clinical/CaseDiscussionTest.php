<?php

namespace Tests\Feature\Clinical;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseReport;
use App\Models\User;
use Tests\Support\ClinicalFixtures;
use Tests\TestCase;

class CaseDiscussionTest extends TestCase
{
    use ClinicalFixtures;

    private function moderator(): User
    {
        $user = $this->makeAppUser('dentist', 'moderator');

        return $user->fresh();
    }

    public function test_comments_replies_edit_delete_and_ownership(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $other = $this->makeAppUser('student');
        $case = $this->makePublishedCase($author);

        $comment = $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', [
            'body' => 'Could you explain the canal negotiation technique?',
        ])->assertCreated();
        $commentId = $comment->json('data.id');

        // Reply to a reply is flattened to a single level.
        $reply = $this->actingAs($other, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', [
            'body' => 'Great question.',
            'parent_id' => $commentId,
        ])->assertCreated();
        $nested = $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', [
            'body' => 'Nested reply.',
            'parent_id' => $reply->json('data.id'),
        ])->assertCreated();
        $this->assertSame($commentId, (int) $nested->json('data.parentId'));

        $list = $this->actingAs($reader, 'sanctum')->getJson('/api/v1/cases/'.$case->id.'/comments')->assertOk();
        $this->assertSame(1, $list->json('meta.total'));
        $this->assertCount(2, $list->json('data.0.replies'));

        // Editing: only the owner may edit.
        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/cases/comments/'.$commentId, ['body' => 'Hijack'])->assertStatus(403);
        $this->actingAs($reader, 'sanctum')->patchJson('/api/v1/cases/comments/'.$commentId, ['body' => 'Edited question'])
            ->assertOk()->assertJsonPath('data.body', 'Edited question');
        $this->assertNotNull(ClinicalCaseComment::findOrFail($commentId)->edited_at);

        // Cannot reply to a comment from another case.
        $otherCase = $this->makePublishedCase($author);
        $foreign = $this->actingAs($other, 'sanctum')->postJson('/api/v1/cases/'.$otherCase->id.'/comments', ['body' => 'Foreign'])->assertCreated();
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', [
            'body' => 'Cross-case reply',
            'parent_id' => $foreign->json('data.id'),
        ])->assertStatus(422);

        // Deleting own comment.
        $this->actingAs($other, 'sanctum')->deleteJson('/api/v1/cases/comments/'.$commentId)->assertStatus(403);
        $this->actingAs($reader, 'sanctum')->deleteJson('/api/v1/cases/comments/'.$commentId)->assertOk();
        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id, 'comments_count' => 0]);
    }

    public function test_only_published_cases_accept_comments(): void
    {
        $author = $this->makeAppUser('dentist');
        $draft = $this->makeCase($author, ['status' => ClinicalCase::STATUS_DRAFT]);

        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/'.$draft->id.'/comments', ['body' => 'Comment'])->assertStatus(403);
        $this->actingAs($this->makeAppUser('student'), 'sanctum')->postJson('/api/v1/cases/'.$draft->id.'/comments', ['body' => 'Comment'])->assertStatus(404);
    }

    public function test_reporting_comments_and_cases_with_duplicate_protection(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $case = $this->makePublishedCase($author);
        $comment = $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', ['body' => 'A comment'])->assertCreated();
        $other = $this->makeAppUser('student');

        // Cannot report own content.
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/reports', [
            'target_type' => 'comment', 'target_id' => $comment->json('data.id'), 'reason' => 'spam',
        ])->assertStatus(422);

        $this->actingAs($other, 'sanctum')->postJson('/api/v1/cases/reports', [
            'target_type' => 'comment', 'target_id' => $comment->json('data.id'), 'reason' => 'misleading', 'details' => 'Claim is not supported.',
        ])->assertCreated();

        // Duplicate open report is rejected.
        $this->actingAs($other, 'sanctum')->postJson('/api/v1/cases/reports', [
            'target_type' => 'comment', 'target_id' => $comment->json('data.id'), 'reason' => 'spam',
        ])->assertStatus(422);

        $this->actingAs($other, 'sanctum')->postJson('/api/v1/cases/reports', [
            'target_type' => 'case', 'target_id' => $case->id, 'reason' => 'privacy', 'details' => 'Possible identifier in image.',
        ])->assertCreated();

        $this->assertDatabaseCount('clinical_case_reports', 2);
    }

    public function test_moderation_hide_restore_remove_records_actions_and_notifies_author(): void
    {
        $author = $this->makeAppUser('dentist');
        $reader = $this->makeAppUser('student');
        $case = $this->makePublishedCase($author);
        $comment = $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/'.$case->id.'/comments', ['body' => 'Unprofessional remark'])->assertCreated();
        $commentId = $comment->json('data.id');

        $moderator = $this->moderator();

        // Readers cannot moderate.
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/cases/moderation/comments/'.$commentId.'/hide')->assertStatus(403);
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/cases/moderation/comments/'.$commentId.'/hide')->assertStatus(403);

        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/cases/moderation/comments/'.$commentId.'/hide', ['reason' => 'Off-topic'])->assertOk();
        $this->assertDatabaseHas('clinical_case_comments', ['id' => $commentId, 'status' => 'hidden']);
        $this->assertDatabaseHas('clinical_cases', ['id' => $case->id, 'comments_count' => 0]);

        // Hidden comment disappears from the public listing.
        $list = $this->actingAs($author, 'sanctum')->getJson('/api/v1/cases/'.$case->id.'/comments')->assertOk();
        $this->assertSame(0, $list->json('meta.total'));

        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/cases/moderation/comments/'.$commentId.'/restore')->assertOk();
        $this->assertDatabaseHas('clinical_case_comments', ['id' => $commentId, 'status' => 'published']);

        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/cases/moderation/comments/'.$commentId.'/remove', ['reason' => 'Contains personal data'])->assertOk();
        $this->assertDatabaseHas('clinical_case_comments', ['id' => $commentId, 'status' => 'removed', 'body' => '']);

        $actions = $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/cases/moderation/actions')->assertOk();
        $this->assertSame(3, $actions->json('meta.total'));
        $this->assertDatabaseHas('moderation_actions', ['action' => 'case_comment_removed', 'target_id' => $commentId]);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $reader->id]);

        // Moderation report handling.
        $report = ClinicalCaseReport::create([
            'reporter_id' => $author->id,
            'clinical_case_id' => $case->id,
            'reason' => 'privacy',
            'status' => 'open',
        ]);
        $reports = $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/cases/moderation/reports?status=open')->assertOk();
        $this->assertSame(1, $reports->json('meta.total'));

        $this->actingAs($moderator, 'sanctum')->patchJson('/api/v1/cases/moderation/reports/'.$report->id, [
            'status' => 'actioned',
            'resolution_note' => 'Comment removed.',
        ])->assertOk()->assertJsonPath('data.status', 'actioned');
        $this->assertDatabaseHas('clinical_case_reports', ['id' => $report->id, 'status' => 'actioned']);
    }
}
