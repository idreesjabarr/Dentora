<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class CommentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $author = $this->author;
        $profile = $author?->profile;
        $isOwner = $user && (int) $this->user_id === (int) $user->id;

        return [
            'id' => $this->id,
            'postId' => $this->post_id,
            'body' => $this->body,
            'status' => $this->status,
            'isOwner' => (bool) $isOwner,
            'canEdit' => (bool) $isOwner,
            'canDelete' => (bool) ($isOwner || ($user && $user->hasPermission('community.moderate'))),
            'editedAt' => $this->edited_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'author' => $author ? [
                'id' => $author->id,
                'name' => $author->name,
                'username' => $profile?->username,
                'avatarUrl' => $profile?->avatar_path ? Storage::disk($mediaDisk)->url($profile->avatar_path) : null,
                'professionalTitle' => $profile?->professional_title,
                'accountType' => $author->account_type,
                'verified' => $profile?->verification_status === 'verified',
            ] : null,
        ];
    }
}
