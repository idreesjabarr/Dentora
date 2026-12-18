<?php

namespace App\Http\Resources;

use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\ClinicalTag;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class ClinicalCaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $author = $this->author;
        $profile = $author?->profile;
        $mediaDisk = (string) config('filesystems.media_disk', 'public');
        $cover = $this->relationLoaded('activeImages') ? $this->activeImages->first() : null;
        $bookmarked = null;

        if ($this->resource->getAttributes() !== [] && array_key_exists('bookmarked_by_me', $this->resource->getAttributes())) {
            $bookmarked = (bool) $this->resource->getAttribute('bookmarked_by_me');
        } elseif ($user && $this->isPublished()) {
            $bookmarked = $this->bookmarks()->where('user_id', $user->id)->exists();
        }

        return [
            'id' => $this->id,
            'status' => $this->status,
            'isFeatured' => (bool) $this->is_featured,
            'language' => $this->language,
            'title' => $this->titleFor(),
            'titles' => $this->titles(),
            'summary' => $this->summaryFor(),
            'summaries' => $this->summaries(),
            'diagnosis' => $this->diagnosis,
            'difficulty' => $this->difficulty,
            'readingMinutes' => $this->readingMinutes(),
            'viewsCount' => (int) $this->views_count,
            'bookmarksCount' => (int) $this->bookmarks_count,
            'commentsCount' => (int) $this->comments_count,
            'bookmarkedByMe' => (bool) $bookmarked,
            'imagesCount' => $this->whenCounted('activeImages', fn () => (int) $this->active_images_count, fn () => $this->activeImages?->count() ?? 0),
            'coverImage' => $cover ? [
                'id' => $cover->id,
                'thumbnailUrl' => '/api/v1/cases/'.$this->id.'/images/'.$cover->id.'/thumbnail',
                'fileUrl' => '/api/v1/cases/'.$this->id.'/images/'.$cover->id.'/file',
                'mediaType' => $cover->media_type,
                'width' => $cover->width,
                'height' => $cover->height,
            ] : null,
            'submittedAt' => $this->submitted_at?->toISOString(),
            'approvedAt' => $this->approved_at?->toISOString(),
            'publishedAt' => $this->published_at?->toISOString(),
            'updatedAt' => $this->updated_at?->toISOString(),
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
            'specialty' => $this->whenLoaded('specialty', fn () => $this->specialty ? $this->specialtyPayload($this->specialty) : null),
            'category' => $this->whenLoaded('category', fn () => $this->category ? $this->categoryPayload($this->category) : null),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->map(fn (ClinicalTag $tag) => [
                'id' => $tag->id,
                'slug' => $tag->slug,
                'name' => $tag->nameFor(),
                'labels' => $tag->labels(),
            ])->values()->all()),
        ];
    }

    public static function specialtyPayload(ClinicalSpecialty $specialty): array
    {
        return [
            'id' => $specialty->id,
            'slug' => $specialty->slug,
            'name' => $specialty->nameFor(),
            'labels' => $specialty->labels(),
        ];
    }

    public static function categoryPayload(ClinicalCategory $category): array
    {
        return [
            'id' => $category->id,
            'slug' => $category->slug,
            'name' => $category->nameFor(),
            'labels' => $category->labels(),
        ];
    }
}
