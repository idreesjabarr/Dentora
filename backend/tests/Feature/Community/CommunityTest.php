<?php

namespace Tests\Feature\Community;

use App\Models\CommunityCategory;
use App\Models\Post;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CommunityTest extends TestCase
{
    private function createPost($user, string $body = 'Sharing an interesting case from clinic today.', ?int $categoryId = null): int
    {
        return $this->actingAs($user, 'sanctum')->postJson('/api/v1/community/posts', [
            'body' => $body,
            'category_id' => $categoryId ?? CommunityCategory::first()->id,
        ])->assertCreated()->json('data.id');
    }

    public function test_user_can_create_edit_and_delete_own_post_and_comment(): void
    {
        $author = $this->makeAppUser('dentist');
        $other = $this->makeAppUser('dentist');
        $postId = $this->createPost($author);

        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/community/posts/'.$postId, ['body' => 'Updated post body'])
            ->assertOk()->assertJsonPath('data.body', 'Updated post body');

        // Ownership enforced on backend.
        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/community/posts/'.$postId, ['body' => 'Hijack'])->assertStatus(403);
        $this->actingAs($other, 'sanctum')->deleteJson('/api/v1/community/posts/'.$postId)->assertStatus(403);

        $comment = $this->actingAs($author, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/comments', ['body' => 'First comment'])
            ->assertCreated();
        $commentId = $comment->json('data.id');

        $this->actingAs($other, 'sanctum')->patchJson('/api/v1/community/comments/'.$commentId, ['body' => 'Nope'])->assertStatus(403);
        $this->actingAs($other, 'sanctum')->deleteJson('/api/v1/community/comments/'.$commentId)->assertStatus(403);

        $this->actingAs($author, 'sanctum')->patchJson('/api/v1/community/comments/'.$commentId, ['body' => 'Edited comment'])
            ->assertOk()->assertJsonPath('data.body', 'Edited comment');

        $this->actingAs($other, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/comments', ['body' => 'Other comment'])->assertCreated();
        $this->assertDatabaseHas('posts', ['id' => $postId, 'comments_count' => 2]);

        $this->actingAs($author, 'sanctum')->deleteJson('/api/v1/community/comments/'.$commentId)->assertOk();
        $this->assertDatabaseHas('posts', ['id' => $postId, 'comments_count' => 1]);

        $this->actingAs($author, 'sanctum')->deleteJson('/api/v1/community/posts/'.$postId)->assertOk();
        $this->assertDatabaseMissing('posts', ['id' => $postId]);
        $this->assertDatabaseMissing('comments', ['post_id' => $postId]);
    }

    public function test_user_generated_content_is_sanitized(): void
    {
        $user = $this->makeAppUser('student');

        $post = $this->actingAs($user, 'sanctum')->postJson('/api/v1/community/posts', [
            'body' => '<script>alert("xss")</script><b>Hello</b> <img src=x onerror=alert(1)>community',
        ])->assertCreated();

        $body = $post->json('data.body');
        $this->assertStringNotContainsString('<', $body);
        $this->assertStringNotContainsString('alert("xss")', $body);
        $this->assertStringContainsString('Hello', $body);
        $this->assertStringContainsString('community', $body);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/community/posts', ['body' => '   '])
            ->assertStatus(422)->assertJsonValidationErrors(['body']);
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/community/posts', ['body' => str_repeat('a', 3100)])
            ->assertStatus(422)->assertJsonValidationErrors(['body']);
    }

    public function test_like_and_unlike_are_idempotent_and_update_counts(): void
    {
        $author = $this->makeAppUser('student');
        $reader = $this->makeAppUser('student');
        $postId = $this->createPost($author);

        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/like')
            ->assertOk()->assertJsonPath('data.liked', true)->assertJsonPath('data.likesCount', 1);
        $this->actingAs($reader, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/like')
            ->assertOk()->assertJsonPath('data.likesCount', 1);

        $this->actingAs($reader, 'sanctum')->getJson('/api/v1/community/posts/'.$postId)->assertOk()
            ->assertJsonPath('data.likedByMe', true)
            ->assertJsonPath('data.likesCount', 1);

        $this->actingAs($reader, 'sanctum')->deleteJson('/api/v1/community/posts/'.$postId.'/like')
            ->assertOk()->assertJsonPath('data.liked', false)->assertJsonPath('data.likesCount', 0);
    }

    public function test_feed_supports_categories_search_sort_and_pagination(): void
    {
        $user = $this->makeAppUser('student');
        $categories = CommunityCategory::orderBy('id')->get();
        $firstId = $this->createPost($user, 'Endodontic case discussion', $categories[0]->id);
        $secondId = $this->createPost($user, 'Orthodontic question about aligners', $categories[1]->id);
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/community/posts/'.$secondId.'/like')->assertOk();

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/categories')->assertOk()->assertJsonCount(5, 'data');

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/posts')
            ->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.id', $secondId);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/posts?category='.$categories[0]->slug)
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $firstId);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/posts?q=aligners')
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $secondId);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/posts?sort=popular')
            ->assertOk()->assertJsonPath('data.0.id', $secondId);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/community/posts?per_page=1&page=2')
            ->assertOk()->assertJsonPath('meta.current_page', 2)->assertJsonCount(1, 'data');
    }

    public function test_users_can_report_posts_and_comments_with_duplicate_protection(): void
    {
        $author = $this->makeAppUser('student');
        $reporter = $this->makeAppUser('student');
        $postId = $this->createPost($author);
        $commentId = $this->actingAs($author, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/comments', ['body' => 'Rude comment'])->json('data.id');

        $this->actingAs($reporter, 'sanctum')->postJson('/api/v1/community/reports', [
            'reportable_type' => 'post', 'reportable_id' => $postId, 'reason' => 'spam', 'details' => 'Looks like spam',
        ])->assertCreated()->assertJsonPath('data.status', 'open');

        // Same reporter, same open target -> rejected.
        $this->actingAs($reporter, 'sanctum')->postJson('/api/v1/community/reports', [
            'reportable_type' => 'post', 'reportable_id' => $postId, 'reason' => 'abuse',
        ])->assertStatus(422);

        // Cannot report own content.
        $this->actingAs($author, 'sanctum')->postJson('/api/v1/community/reports', [
            'reportable_type' => 'comment', 'reportable_id' => $commentId, 'reason' => 'other',
        ])->assertStatus(422);

        $this->actingAs($reporter, 'sanctum')->postJson('/api/v1/community/reports', [
            'reportable_type' => 'comment', 'reportable_id' => $commentId, 'reason' => 'abuse',
        ])->assertCreated();

        $this->assertDatabaseCount('content_reports', 2);
    }

    public function test_moderation_hides_restores_records_actions_and_notifies_author(): void
    {
        $author = $this->makeAppUser('student');
        $reporter = $this->makeAppUser('student');
        $moderator = $this->makeAppUser('dentist', 'moderator');
        $postId = $this->createPost($author);
        $commentId = $this->actingAs($author, 'sanctum')->postJson('/api/v1/community/posts/'.$postId.'/comments', ['body' => 'Reported comment'])->json('data.id');

        $reportId = $this->actingAs($reporter, 'sanctum')->postJson('/api/v1/community/reports', [
            'reportable_type' => 'post', 'reportable_id' => $postId, 'reason' => 'abuse',
        ])->json('data.id');

        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/admin/moderation/reports')
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.target.id', $postId);

        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/admin/moderation/posts/'.$postId.'/hide', [
            'reason' => 'Breaks community rules', 'report_id' => $reportId,
        ])->assertOk()->assertJsonPath('data.status', 'hidden');

        // Hidden post is no longer public (community requires authentication).
        $this->asGuest()->getJson('/api/v1/community/posts/'.$postId)->assertStatus(401);
        $this->actingAs($reporter, 'sanctum')->getJson('/api/v1/community/posts/'.$postId)->assertStatus(404);
        $this->actingAs($reporter, 'sanctum')->getJson('/api/v1/community/posts')->assertJsonPath('meta.total', 0);

        // Owner and moderator can still see it.
        $this->actingAs($author, 'sanctum')->getJson('/api/v1/community/posts/'.$postId)->assertOk()->assertJsonPath('data.status', 'hidden');
        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/community/posts?include_hidden=1')->assertOk()->assertJsonPath('meta.total', 1);

        // Moderator action + audit recorded, author notified.
        $this->assertDatabaseHas('moderation_actions', ['action' => 'post_hidden', 'target_id' => $postId, 'target_user_id' => $author->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community.post_hidden']);
        $this->assertSame(1, $author->notifications()->count());
        $this->assertSame('moderation', $author->notifications()->first()->data['kind']);

        // Report review.
        $this->actingAs($moderator, 'sanctum')->patchJson('/api/v1/admin/moderation/reports/'.$reportId, [
            'status' => 'actioned', 'resolution_note' => 'Post hidden',
        ])->assertOk()->assertJsonPath('data.status', 'actioned');
        $this->assertDatabaseHas('content_reports', ['id' => $reportId, 'status' => 'actioned', 'reviewed_by' => $moderator->id]);

        // Restore.
        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/admin/moderation/posts/'.$postId.'/restore')->assertOk()->assertJsonPath('data.status', 'published');
        $this->actingAs($reporter, 'sanctum')->getJson('/api/v1/community/posts/'.$postId)->assertOk();

        // Comment moderation.
        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/admin/moderation/comments/'.$commentId.'/hide', ['reason' => 'Abuse'])->assertOk()->assertJsonPath('data.status', 'hidden');
        $this->assertDatabaseHas('posts', ['id' => $postId, 'comments_count' => 0]);
        $this->actingAs($moderator, 'sanctum')->postJson('/api/v1/admin/moderation/comments/'.$commentId.'/restore')->assertOk();
        $this->assertDatabaseHas('posts', ['id' => $postId, 'comments_count' => 1]);

        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/admin/moderation/actions')
            ->assertOk()->assertJsonPath('meta.total', 5);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community.comment_hidden']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community.report_actioned']);
    }

    public function test_non_moderators_cannot_access_moderation_endpoints(): void
    {
        $student = $this->makeAppUser('student');
        $author = $this->makeAppUser('student');
        $postId = $this->createPost($author);

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/moderation/reports')->assertStatus(403);
        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/moderation/actions')->assertStatus(403);
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/admin/moderation/posts/'.$postId.'/hide')->assertStatus(403);
        $this->assertDatabaseHas('posts', ['id' => $postId, 'status' => 'published']);
        $this->assertDatabaseCount('moderation_actions', 0);
    }

    public function test_moderator_can_delete_others_content_but_cannot_edit_it(): void
    {
        $author = $this->makeAppUser('student');
        $moderator = $this->makeAppUser('dentist', 'moderator');
        $postId = $this->createPost($author);

        $this->actingAs($moderator, 'sanctum')->patchJson('/api/v1/community/posts/'.$postId, ['body' => 'Moderator edit'])->assertStatus(403);
        $this->actingAs($moderator, 'sanctum')->deleteJson('/api/v1/community/posts/'.$postId)->assertOk();

        $this->assertDatabaseMissing('posts', ['id' => $postId]);
        $this->assertDatabaseHas('moderation_actions', ['action' => 'post_deleted', 'target_id' => $postId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'community.post_deleted']);
    }

    public function test_post_image_upload_is_restricted_to_images(): void
    {
        Storage::fake('public');
        $author = $this->makeAppUser('student');

        $this->actingAs($author, 'sanctum')->post('/api/v1/community/posts', [
            'body' => 'With bad file',
            'image' => UploadedFile::fake()->create('payload.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors(['image']);

        $created = $this->actingAs($author, 'sanctum')->post('/api/v1/community/posts', [
            'body' => 'With image',
            'image' => UploadedFile::fake()->image('case.jpg', 600, 400),
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->assertNotNull($created->json('data.imageUrl'));
        $this->assertDatabaseHas('posts', ['id' => $created->json('data.id')]);
        $this->assertNotNull(Post::find($created->json('data.id'))->image_path);
    }
}
