<?php

namespace App\Http\Resources;

use App\Models\ClinicalCaseComment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class ClinicalCaseCommentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $author = $this->author;
        $profile = $author?->profile;
        $mediaDisk = (string) config('filesystems.media_disk', 'public');

        return [
            'id' => $this->id,
            'caseId' => $this->clinical_case_id,
            'parentId' => $this->parent_id,
            'body' => $this->body,
            'status' => $this->status,
            'editedAt' => $this->edited_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'canEdit' => (bool) ($user && Gate::forUser($user)->allows('update', $this->resource)),
            'canDelete' => (bool) ($user && Gate::forUser($user)->allows('delete', $this->resource)),
            'canModerate' => (bool) ($user && ($user->hasPermission('cases.moderate_comments') || $user->hasPermission('cases.manage_all'))),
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
            'replies' => $this->whenLoaded('replies', fn () => $this->replies
                ->map(fn (ClinicalCaseComment $reply) => (new self($reply))->resolve($request))
                ->values()->all()),
        ];
    }
}
