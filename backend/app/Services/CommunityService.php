<?php

namespace App\Services;

use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\ModerationAction;
use App\Models\Post;
use App\Models\PostLike;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CommunityService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    // ----- Feed & posts -----

    public function listPosts(User $user, array $filters): LengthAwarePaginator
    {
        $isModerator = $user->hasPermission('community.moderate');

        return Post::query()
            ->with(['author.profile', 'category'])
            ->withExists(['likes as liked_by_me' => fn ($query) => $query->where('user_id', $user->id)])
            ->when($filters['category'] ?? null, fn ($query, $slug) => $query->whereHas('category', fn ($q) => $q->where('slug', $slug)))
            ->when($filters['q'] ?? null, function ($query, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $query->whereRaw('LOWER(body) LIKE ?', [$like]);
            })
            ->when($filters['status'] ?? null, function ($query, $status) use ($isModerator) {
                if ($isModerator && in_array($status, [Post::STATUS_PUBLISHED, Post::STATUS_HIDDEN], true)) {
                    $query->where('status', $status);
                } else {
                    $query->where('status', Post::STATUS_PUBLISHED);
                }
            }, function ($query) use ($filters, $isModerator) {
                if (! ($isModerator && filter_var($filters['include_hidden'] ?? false, FILTER_VALIDATE_BOOLEAN))) {
                    $query->where('status', Post::STATUS_PUBLISHED);
                }
            })
            ->when(($filters['sort'] ?? null) === 'popular', fn ($query) => $query->orderByDesc('likes_count')->orderByDesc('id'), fn ($query) => $query->orderByDesc('created_at')->orderByDesc('id'))
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    public function findPostForUser(User $user, int $postId): Post
    {
        $post = Post::with(['author.profile', 'category'])->findOrFail($postId);

        if (! $post->isPublished()) {
            $isOwner = (int) $post->user_id === (int) $user->id;
            if (! $isOwner && ! $user->hasPermission('community.moderate')) {
                abort(404);
            }
        }

        return $post;
    }

    public function createPost(User $user, array $data, ?UploadedFile $image = null): Post
    {
        $body = $this->sanitize($data['body'] ?? '');

        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write something before posting.']]);
        }
        $this->assertLength($body, 3000, 'body');

        $imagePath = null;
        if ($image) {
            $imagePath = $image->store('community/posts', (string) config('filesystems.media_disk', 'public'));
        }

        $post = DB::transaction(function () use ($user, $data, $body, $imagePath) {
            $post = Post::create([
                'user_id' => $user->id,
                'category_id' => $data['category_id'] ?? null,
                'body' => $body,
                'image_path' => $imagePath,
                'status' => Post::STATUS_PUBLISHED,
            ]);

            $this->audit->log('community.post_created', $post, 'Community post created.', ['post_id' => $post->id], $user->id);

            return $post;
        });

        return $post->fresh(['author.profile', 'category']);
    }

    public function updatePost(User $user, Post $post, array $data): Post
    {
        Gate::forUser($user)->authorize('update', $post);

        $body = $this->sanitize($data['body'] ?? $post->body);
        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write something before posting.']]);
        }
        $this->assertLength($body, 3000, 'body');

        $post->update([
            'body' => $body,
            'category_id' => array_key_exists('category_id', $data) ? $data['category_id'] : $post->category_id,
            'edited_at' => now(),
        ]);

        $this->audit->log('community.post_updated', $post, 'Community post edited.', ['post_id' => $post->id], $user->id);

        return $post->fresh(['author.profile', 'category']);
    }

    public function updatePostImage(User $user, Post $post, UploadedFile $file): Post
    {
        Gate::forUser($user)->authorize('update', $post);

        $disk = (string) config('filesystems.media_disk', 'public');
        $previous = $post->image_path;
        $path = $file->store('community/posts', $disk);
        $post->update(['image_path' => $path, 'edited_at' => now()]);

        if ($previous && $previous !== $path) {
            Storage::disk($disk)->delete($previous);
        }

        return $post->fresh(['author.profile', 'category']);
    }

    public function removePostImage(User $user, Post $post): Post
    {
        Gate::forUser($user)->authorize('update', $post);

        if ($post->image_path) {
            Storage::disk((string) config('filesystems.media_disk', 'public'))->delete($post->image_path);
        }
        $post->update(['image_path' => null, 'edited_at' => now()]);

        return $post->fresh(['author.profile', 'category']);
    }

    public function deletePost(User $user, Post $post): void
    {
        Gate::forUser($user)->authorize('delete', $post);

        $image = $post->image_path;
        $isModeratorAction = (int) $post->user_id !== (int) $user->id;

        DB::transaction(function () use ($user, $post, $isModeratorAction) {
            if ($isModeratorAction) {
                $this->recordModerationAction($user, 'post_deleted', 'post', $post->id, $post->user_id, null, 'Deleted by moderator');
            }
            $this->audit->log('community.post_deleted', $post, 'Community post deleted.', ['post_id' => $post->id], $user->id);
            $post->delete();
        });

        if ($image) {
            Storage::disk((string) config('filesystems.media_disk', 'public'))->delete($image);
        }
    }

    public function like(User $user, Post $post): array
    {
        if (! $post->isPublished()) {
            throw new AccessDeniedHttpException('This post is not available.');
        }

        DB::transaction(function () use ($user, $post) {
            PostLike::firstOrCreate(['post_id' => $post->id, 'user_id' => $user->id]);
            $post->update(['likes_count' => $post->likes()->count()]);
        });

        return ['liked' => true, 'likesCount' => $post->fresh()->likes_count];
    }

    public function unlike(User $user, Post $post): array
    {
        DB::transaction(function () use ($user, $post) {
            PostLike::where('post_id', $post->id)->where('user_id', $user->id)->delete();
            $post->update(['likes_count' => $post->likes()->count()]);
        });

        return ['liked' => false, 'likesCount' => $post->fresh()->likes_count];
    }

    // ----- Comments -----

    public function listComments(User $user, Post $post, array $filters): LengthAwarePaginator
    {
        $isModerator = $user->hasPermission('community.moderate') || (int) $post->user_id === (int) $user->id;

        return Comment::query()
            ->with(['author.profile'])
            ->where('post_id', $post->id)
            ->when(! $isModerator, fn ($query) => $query->where('status', Comment::STATUS_PUBLISHED))
            ->orderBy('id')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 50))
            ->withQueryString();
    }

    public function createComment(User $user, Post $post, array $data): Comment
    {
        if (! $post->isPublished()) {
            throw new AccessDeniedHttpException('This post is not open for comments.');
        }

        $body = $this->sanitize($data['body'] ?? '');
        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write a comment before sending.']]);
        }
        $this->assertLength($body, 1500, 'body');

        $comment = DB::transaction(function () use ($user, $post, $body) {
            $comment = Comment::create([
                'post_id' => $post->id,
                'user_id' => $user->id,
                'body' => $body,
                'status' => Comment::STATUS_PUBLISHED,
            ]);

            $post->update(['comments_count' => Comment::where('post_id', $post->id)->where('status', Comment::STATUS_PUBLISHED)->count()]);

            return $comment;
        });

        return $comment->fresh(['author.profile']);
    }

    public function updateComment(User $user, Comment $comment, array $data): Comment
    {
        Gate::forUser($user)->authorize('update', $comment);

        $body = $this->sanitize($data['body'] ?? $comment->body);
        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write a comment before sending.']]);
        }
        $this->assertLength($body, 1500, 'body');

        $comment->update(['body' => $body, 'edited_at' => now()]);

        return $comment->fresh(['author.profile']);
    }

    public function deleteComment(User $user, Comment $comment): void
    {
        Gate::forUser($user)->authorize('delete', $comment);

        $post = $comment->post;
        $isModeratorAction = (int) $comment->user_id !== (int) $user->id;

        DB::transaction(function () use ($user, $comment, $post, $isModeratorAction) {
            if ($isModeratorAction) {
                $this->recordModerationAction($user, 'comment_deleted', 'comment', $comment->id, $comment->user_id, null, 'Deleted by moderator');
            }
            $this->audit->log('community.comment_deleted', $comment, 'Comment deleted.', ['comment_id' => $comment->id], $user->id);
            $comment->delete();
            if ($post) {
                $post->update(['comments_count' => Comment::where('post_id', $post->id)->where('status', Comment::STATUS_PUBLISHED)->count()]);
            }
        });
    }

    // ----- Reports -----

    public function report(User $user, array $data): ContentReport
    {
        $type = $data['reportable_type'];
        $target = $type === 'post'
            ? Post::findOrFail((int) $data['reportable_id'])
            : Comment::findOrFail((int) $data['reportable_id']);

        if ((int) $target->user_id === (int) $user->id) {
            throw ValidationException::withMessages(['reportable_id' => ['You cannot report your own content.']]);
        }

        $existing = ContentReport::where('reporter_id', $user->id)
            ->where('status', ContentReport::STATUS_OPEN)
            ->when($type === 'post', fn ($q) => $q->where('post_id', $target->id), fn ($q) => $q->where('comment_id', $target->id))
            ->exists();

        if ($existing) {
            throw ValidationException::withMessages(['reportable_id' => ['You already reported this content. Our team will review it.']]);
        }

        $report = ContentReport::create([
            'reporter_id' => $user->id,
            'post_id' => $type === 'post' ? $target->id : null,
            'comment_id' => $type === 'comment' ? $target->id : null,
            'reason' => $data['reason'],
            'details' => $this->sanitize($data['details'] ?? '') ?: null,
            'status' => ContentReport::STATUS_OPEN,
        ]);

        $this->audit->log('community.content_reported', $report, 'Content reported for review.', [
            'type' => $type,
            'id' => $target->id,
            'reason' => $report->reason,
        ], $user->id);

        return $report;
    }

    // ----- Moderation -----

    public function reports(array $filters): LengthAwarePaginator
    {
        return ContentReport::query()
            ->with(['reporter:id,name,email', 'post.author.profile', 'post.category', 'comment.author.profile', 'comment.post:id,body', 'reviewer:id,name'])
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function updateReport(User $user, ContentReport $report, string $status, ?string $note): ContentReport
    {
        if (! in_array($status, [ContentReport::STATUS_REVIEWED, ContentReport::STATUS_DISMISSED, ContentReport::STATUS_ACTIONED], true)) {
            throw ValidationException::withMessages(['status' => ['Unsupported report status.']]);
        }

        $report->update([
            'status' => $status,
            'resolution_note' => $note,
            'reviewed_by' => $user->id,
            'reviewed_at' => now(),
        ]);

        $this->recordModerationAction($user, 'report_'.$status, 'report', $report->id, null, $report->id, $note);
        $this->audit->log('community.report_'.$status, $report, 'Report marked '.$status.'.', ['report_id' => $report->id], $user->id);

        return $report->fresh(['reporter:id,name,email', 'post.author.profile', 'comment.author.profile', 'reviewer:id,name']);
    }

    public function setPostStatus(User $user, Post $post, string $status, ?string $reason = null, ?int $reportId = null): Post
    {
        Gate::forUser($user)->authorize('moderate', Post::class);

        $targetStatus = $status === 'hidden' ? Post::STATUS_HIDDEN : Post::STATUS_PUBLISHED;
        $action = $status === 'hidden' ? 'post_hidden' : 'post_restored';

        DB::transaction(function () use ($user, $post, $targetStatus, $action, $reason, $reportId) {
            $post->update(['status' => $targetStatus]);
            $this->recordModerationAction($user, $action, 'post', $post->id, $post->user_id, $reportId, $reason);
            $this->audit->log('community.'.$action, $post, 'Post '.($targetStatus === Post::STATUS_HIDDEN ? 'hidden' : 'restored').'.', ['post_id' => $post->id], $user->id);
        });

        if ((int) $post->user_id !== (int) $user->id) {
            $this->notifyModeration($post->user_id, $targetStatus === Post::STATUS_HIDDEN ? 'Post hidden by moderation' : 'Post restored', $targetStatus === Post::STATUS_HIDDEN ? 'One of your community posts was hidden after a moderation review.' : 'One of your community posts was restored.', $status === 'hidden' ? 'hidden' : 'restored', 'post', $post->id);
        }

        return $post->fresh(['author.profile', 'category']);
    }

    public function setCommentStatus(User $user, Comment $comment, string $status, ?string $reason = null, ?int $reportId = null): Comment
    {
        Gate::forUser($user)->authorize('moderate', Comment::class);

        $targetStatus = $status === 'hidden' ? Comment::STATUS_HIDDEN : Comment::STATUS_PUBLISHED;
        $action = $status === 'hidden' ? 'comment_hidden' : 'comment_restored';
        $post = $comment->post;

        DB::transaction(function () use ($user, $comment, $post, $targetStatus, $action, $reason, $reportId) {
            $comment->update(['status' => $targetStatus]);
            $this->recordModerationAction($user, $action, 'comment', $comment->id, $comment->user_id, $reportId, $reason);
            $this->audit->log('community.'.$action, $comment, 'Comment '.($targetStatus === Comment::STATUS_HIDDEN ? 'hidden' : 'restored').'.', ['comment_id' => $comment->id], $user->id);
            if ($post) {
                $post->update(['comments_count' => Comment::where('post_id', $post->id)->where('status', Comment::STATUS_PUBLISHED)->count()]);
            }
        });

        if ((int) $comment->user_id !== (int) $user->id) {
            $this->notifyModeration($comment->user_id, $targetStatus === Comment::STATUS_HIDDEN ? 'Comment hidden by moderation' : 'Comment restored', $targetStatus === Comment::STATUS_HIDDEN ? 'One of your comments was hidden after a moderation review.' : 'One of your comments was restored.', $status === 'hidden' ? 'hidden' : 'restored', 'comment', $comment->id);
        }

        return $comment->fresh(['author.profile']);
    }

    public function actions(array $filters): LengthAwarePaginator
    {
        return ModerationAction::query()
            ->with(['moderator:id,name,email', 'targetUser:id,name,email'])
            ->when($filters['action'] ?? null, fn ($query, $action) => $query->where('action', $action))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 50))
            ->withQueryString();
    }

    public function stats(): array
    {
        return [
            'openReports' => ContentReport::where('status', ContentReport::STATUS_OPEN)->count(),
            'totalReports' => ContentReport::count(),
            'hiddenPosts' => Post::where('status', Post::STATUS_HIDDEN)->count(),
            'hiddenComments' => Comment::where('status', Comment::STATUS_HIDDEN)->count(),
            'posts' => Post::count(),
            'comments' => Comment::count(),
            'actionsToday' => ModerationAction::where('created_at', '>=', now()->startOfDay())->count(),
        ];
    }

    // ----- Helpers -----

    private function recordModerationAction(User $moderator, string $action, ?string $targetType, ?int $targetId, ?int $targetUserId, ?int $reportId, ?string $reason): ModerationAction
    {
        return ModerationAction::create([
            'moderator_id' => $moderator->id,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'target_user_id' => $targetUserId,
            'report_id' => $reportId,
            'reason' => $reason,
            'created_at' => now(),
        ]);
    }

    private function notifyModeration(int $userId, string $title, string $body, string $action, string $targetType, int $targetId): void
    {
        $user = User::find($userId);
        if (! $user) {
            return;
        }

        $this->notifications->send(
            $user,
            'moderation',
            $title,
            $body,
            $targetType === 'post' ? '/community/'.$targetId : '/community',
            ['action' => $action, 'targetType' => $targetType, 'targetId' => $targetId]
        );
    }

    private function sanitize(?string $text): string
    {
        $text = (string) $text;
        $text = preg_replace('#<(script|style)[^>]*>.*?</\1>#is', '', $text) ?? '';
        $text = strip_tags($text);
        $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? '';

        return trim($text);
    }

    private function assertLength(string $text, int $max, string $field): void
    {
        if (mb_strlen($text) > $max) {
            throw ValidationException::withMessages([$field => ["The {$field} may not be longer than {$max} characters."]]);
        }
    }
}
