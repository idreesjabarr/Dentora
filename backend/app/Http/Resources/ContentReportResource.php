<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ContentReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $targetType = $this->post_id ? 'post' : 'comment';
        $post = $this->post;
        $comment = $this->comment;

        $target = $targetType === 'post'
            ? ($post ? [
                'type' => 'post',
                'id' => $post->id,
                'body' => $post->body,
                'status' => $post->status,
                'author' => $post->author ? ['id' => $post->author->id, 'name' => $post->author->name] : null,
            ] : null)
            : ($comment ? [
                'type' => 'comment',
                'id' => $comment->id,
                'body' => $comment->body,
                'status' => $comment->status,
                'postId' => $comment->post_id,
                'author' => $comment->author ? ['id' => $comment->author->id, 'name' => $comment->author->name] : null,
            ] : null);

        return [
            'id' => $this->id,
            'reason' => $this->reason,
            'details' => $this->details,
            'status' => $this->status,
            'resolutionNote' => $this->resolution_note,
            'reviewedAt' => $this->reviewed_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'reporter' => $this->reporter ? ['id' => $this->reporter->id, 'name' => $this->reporter->name] : null,
            'reviewer' => $this->reviewer ? ['id' => $this->reviewer->id, 'name' => $this->reviewer->name] : null,
            'target' => $target,
        ];
    }
}
