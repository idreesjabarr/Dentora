<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class PostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $author = $this->author;
        $profile = $author?->profile;
        $isOwner = $user && (int) $this->user_id === (int) $user->id;
        $liked = null;

        if ($this->resource->getAttributes() !== [] && array_key_exists('liked_by_me', $this->resource->getAttributes())) {
            $liked = (bool) $this->resource->getAttribute('liked_by_me');
        } elseif ($user) {
            $liked = $this->likes()->where('user_id', $user->id)->exists();
        }

        return [
            'id' => $this->id,
            'body' => $this->body,
            'imageUrl' => $this->image_path ? Storage::disk($mediaDisk)->url($this->image_path) : null,
            'status' => $this->status,
            'likesCount' => (int) $this->likes_count,
            'commentsCount' => (int) $this->comments_count,
            'likedByMe' => (bool) $liked,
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
                'specialisation' => $profile?->specialisation,
                'accountType' => $author->account_type,
                'verified' => $profile?->verification_status === 'verified',
            ] : null,
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'slug' => $this->category->slug,
                'name' => $this->category->nameFor(),
            ] : null),
        ];
    }
}
