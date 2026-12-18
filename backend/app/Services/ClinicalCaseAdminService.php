<?php

namespace App\Services;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseBookmark;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseImage;
use App\Models\ClinicalCaseReport;
use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\ClinicalTag;
use App\Models\ModerationAction;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Support\HtmlSanitizer;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ClinicalCaseAdminService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly ClinicalCaseService $cases,
    ) {}

    // ----- Analytics -----

    public function stats(): array
    {
        $statusCounts = ClinicalCase::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $avgTurnaround = ClinicalCase::query()
            ->whereNotNull('submitted_at')
            ->whereNotNull('approved_at')
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (approved_at - submitted_at)) / 3600) as avg_hours')
            ->value('avg_hours');

        $avgSubmissionToPublish = ClinicalCase::query()
            ->whereNotNull('submitted_at')
            ->whereNotNull('published_at')
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (published_at - submitted_at)) / 3600) as avg_hours')
            ->value('avg_hours');

        $specialtyDistribution = ClinicalSpecialty::query()
            ->leftJoin('clinical_cases', function ($join) {
                $join->on('clinical_cases.specialty_id', '=', 'clinical_specialties.id')
                    ->where('clinical_cases.status', '=', ClinicalCase::STATUS_PUBLISHED);
            })
            ->selectRaw('clinical_specialties.id, clinical_specialties.slug, clinical_specialties.name_en, clinical_specialties.name_ku, clinical_specialties.name_ar, COUNT(clinical_cases.id) as cases_count')
            ->groupBy('clinical_specialties.id', 'clinical_specialties.slug', 'clinical_specialties.name_en', 'clinical_specialties.name_ku', 'clinical_specialties.name_ar')
            ->orderByDesc('cases_count')
            ->orderBy('clinical_specialties.position')
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'slug' => $row->slug,
                'name' => $row->name_en,
                'labels' => ['ku' => $row->name_ku ?: $row->name_en, 'ar' => $row->name_ar ?: $row->name_en, 'en' => $row->name_en],
                'publishedCases' => (int) $row->cases_count,
            ])->values()->all();

        $publicationActivity = $this->monthlySeries('published_at');
        $submissionTrends = $this->monthlySeries('submitted_at');

        $mostViewed = ClinicalCase::query()
            ->where('status', ClinicalCase::STATUS_PUBLISHED)
            ->with('specialty:id,name_en,name_ku,name_ar')
            ->where('views_count', '>', 0)
            ->orderByDesc('views_count')
            ->limit(10)
            ->get()
            ->map(fn (ClinicalCase $c) => [
                'id' => $c->id,
                'title' => $c->titleFor('en'),
                'titles' => $c->titles(),
                'viewsCount' => (int) $c->views_count,
                'commentsCount' => (int) $c->comments_count,
                'publishedAt' => $c->published_at?->toISOString(),
            ])->values()->all();

        $contributors = ClinicalCase::query()
            ->join('users', 'users.id', '=', 'clinical_cases.author_id')
            ->selectRaw('users.id, users.name, COUNT(clinical_cases.id) as total, COUNT(*) FILTER (WHERE clinical_cases.status = ?) as published', [ClinicalCase::STATUS_PUBLISHED])
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('total')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'userId' => (int) $row->id,
                'name' => $row->name,
                'totalCases' => (int) $row->total,
                'publishedCases' => (int) $row->published,
            ])->values()->all();

        $recentModeration = ModerationAction::query()
            ->with(['moderator:id,name', 'targetUser:id,name'])
            ->whereIn('target_type', ['clinical_case_comment', 'clinical_case_report', 'clinical_case_image', 'clinical_case'])
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(fn (ModerationAction $a) => [
                'id' => $a->id,
                'action' => $a->action,
                'targetType' => $a->target_type,
                'targetId' => $a->target_id,
                'moderator' => $a->moderator ? ['id' => $a->moderator->id, 'name' => $a->moderator->name] : null,
                'targetUser' => $a->targetUser ? ['id' => $a->targetUser->id, 'name' => $a->targetUser->name] : null,
                'reason' => $a->reason,
                'createdAt' => $a->created_at?->toISOString(),
            ])->values()->all();

        $statusMap = collect(ClinicalCase::STATUSES)->mapWithKeys(fn ($s) => [$s => (int) ($statusCounts[$s] ?? 0)])->all();

        return [
            'totals' => [
                'total' => array_sum($statusMap),
                'published' => $statusMap[ClinicalCase::STATUS_PUBLISHED],
                'pendingSubmissions' => $statusMap[ClinicalCase::STATUS_SUBMITTED],
                'underReview' => $statusMap[ClinicalCase::STATUS_UNDER_REVIEW],
                'approved' => $statusMap[ClinicalCase::STATUS_APPROVED],
                'rejected' => $statusMap[ClinicalCase::STATUS_REJECTED],
                'revisionRequested' => $statusMap[ClinicalCase::STATUS_REVISION_REQUESTED],
                'draft' => $statusMap[ClinicalCase::STATUS_DRAFT],
                'archived' => $statusMap[ClinicalCase::STATUS_ARCHIVED],
                'bookmarks' => ClinicalCaseBookmark::query()->count(),
                'comments' => ClinicalCaseComment::where('status', ClinicalCaseComment::STATUS_PUBLISHED)->count(),
                'totalViews' => (int) ClinicalCase::sum('views_count'),
            ],
            'byStatus' => $statusMap,
            'bySpecialty' => $specialtyDistribution,
            'publicationActivity' => $publicationActivity,
            'submissionTrends' => $submissionTrends,
            'averageReviewTurnaroundHours' => $avgTurnaround !== null ? round((float) $avgTurnaround, 1) : null,
            'averageSubmissionToPublishHours' => $avgSubmissionToPublish !== null ? round((float) $avgSubmissionToPublish, 1) : null,
            'mostViewed' => $mostViewed,
            'topContributors' => $contributors,
            'moderation' => [
                'openReports' => ClinicalCaseReport::where('status', ClinicalCaseReport::STATUS_OPEN)->count(),
                'totalReports' => ClinicalCaseReport::count(),
                'hiddenComments' => ClinicalCaseComment::where('status', ClinicalCaseComment::STATUS_HIDDEN)->count(),
                'removedComments' => ClinicalCaseComment::where('status', ClinicalCaseComment::STATUS_REMOVED)->count(),
                'removedImages' => ClinicalCaseImage::where('status', ClinicalCaseImage::STATUS_REMOVED)->count(),
                'recentActions' => $recentModeration,
            ],
        ];
    }

    private function monthlySeries(string $column): array
    {
        $since = now()->subMonths(5)->startOfMonth();

        $rows = ClinicalCase::query()
            ->whereNotNull($column)
            ->where($column, '>=', $since)
            ->selectRaw("to_char(date_trunc('month', {$column}), 'YYYY-MM') as month, COUNT(*) as aggregate")
            ->groupByRaw("date_trunc('month', {$column})")
            ->orderByRaw("date_trunc('month', {$column})")
            ->pluck('aggregate', 'month');

        $series = [];
        for ($i = 5; $i >= 0; $i--) {
            $month = now()->subMonths($i)->format('Y-m');
            $series[] = ['month' => $month, 'count' => (int) ($rows[$month] ?? 0)];
        }

        return $series;
    }

    // ----- Admin case management -----

    public function listCases(array $filters)
    {
        return ClinicalCase::query()
            ->with(['author.profile', 'specialty', 'category', 'tags'])
            ->withCount(['activeImages', 'comments', 'bookmarks'])
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['specialty'] ?? null, fn ($q, $slug) => $q->whereHas('specialty', fn ($s) => $s->where('slug', $slug)))
            ->when($filters['author'] ?? null, function ($q, $author) {
                if (is_numeric($author)) {
                    $q->where('author_id', (int) $author);
                } else {
                    $q->whereHas('author', fn ($a) => $a->whereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower($author).'%']));
                }
            })
            ->when($filters['featured'] ?? null, fn ($q, $val) => $q->where('is_featured', filter_var($val, FILTER_VALIDATE_BOOLEAN)))
            ->when($filters['q'] ?? null, function ($q, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $q->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title_ku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_ar) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(diagnosis) LIKE ?', [$like])
                        ->orWhereHas('author', fn ($a) => $a->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            })
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function setFeatured(User $user, ClinicalCase $case, bool $featured): ClinicalCase
    {
        Gate::forUser($user)->authorize('manageTaxonomy', ClinicalCase::class);

        if ($featured && $case->status !== ClinicalCase::STATUS_PUBLISHED) {
            throw ValidationException::withMessages(['is_featured' => ['Only published cases can be featured.']]);
        }

        $case->update(['is_featured' => $featured]);
        $this->audit->log($featured ? 'clinical.case_featured' : 'clinical.case_unfeatured', $case, 'Clinical case featured state changed.', ['case_id' => $case->id], $user->id);

        return $case->fresh();
    }

    // ----- Media management -----

    public function listMedia(array $filters)
    {
        return ClinicalCaseImage::query()
            ->with(['clinicalCase:id,title_ku,title_ar,title_en,author_id,status', 'clinicalCase.author:id,name'])
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['case_id'] ?? null, fn ($q, $id) => $q->where('clinical_case_id', (int) $id))
            ->when($filters['media_type'] ?? null, fn ($q, $type) => $q->where('media_type', $type))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 50))
            ->withQueryString();
    }

    public function removeMedia(User $user, ClinicalCaseImage $image, ?string $reason = null): ClinicalCaseImage
    {
        Gate::forUser($user)->authorize('manageTaxonomy', ClinicalCase::class);
        Gate::forUser($user)->authorize('moderateComments', ClinicalCase::class);

        if ($image->status === ClinicalCaseImage::STATUS_REMOVED) {
            return $image;
        }

        $reason = $reason !== null ? HtmlSanitizer::plain($reason, 500) : null;

        DB::transaction(function () use ($user, $image, $reason) {
            $image->update([
                'status' => ClinicalCaseImage::STATUS_REMOVED,
                'removed_by' => $user->id,
                'removed_at' => now(),
                'caption' => null,
                'description' => null,
            ]);

            ModerationAction::create([
                'moderator_id' => $user->id,
                'action' => 'case_image_removed',
                'target_type' => 'clinical_case_image',
                'target_id' => $image->id,
                'target_user_id' => $image->clinicalCase?->author_id,
                'reason' => $reason,
                'created_at' => now(),
            ]);

            $this->audit->log('clinical.case_image_moderated', $image, 'Clinical media removed by administrator.', ['image_id' => $image->id, 'case_id' => $image->clinical_case_id], $user->id);
        });

        // Files are deleted from storage so the material can no longer be served.
        $disk = $this->cases->disk();
        foreach (array_filter([$image->path, $image->thumbnail_path]) as $path) {
            Storage::disk($disk)->delete($path);
        }

        return $image->fresh();
    }

    // ----- Taxonomy management -----

    public function createSpecialty(array $data): ClinicalSpecialty
    {
        $slug = $data['slug'] ?? ClinicalSpecialty::uniqueSlug($data['name_en']);
        if (ClinicalSpecialty::where('slug', $slug)->exists()) {
            throw ValidationException::withMessages(['slug' => ['A specialty with that slug already exists.']]);
        }

        return ClinicalSpecialty::create([
            'slug' => $slug,
            'name_en' => HtmlSanitizer::plain($data['name_en'], 140),
            'name_ku' => isset($data['name_ku']) ? HtmlSanitizer::plain($data['name_ku'], 140) : null,
            'name_ar' => isset($data['name_ar']) ? HtmlSanitizer::plain($data['name_ar'], 140) : null,
            'description_ku' => isset($data['description_ku']) ? HtmlSanitizer::plain($data['description_ku'], 2000) : null,
            'description_ar' => isset($data['description_ar']) ? HtmlSanitizer::plain($data['description_ar'], 2000) : null,
            'description_en' => isset($data['description_en']) ? HtmlSanitizer::plain($data['description_en'], 2000) : null,
            'required_sections' => $data['required_sections'] ?? null,
            'position' => $data['position'] ?? ((int) ClinicalSpecialty::max('position') + 1),
            'is_active' => $data['is_active'] ?? true,
        ]);
    }

    public function updateSpecialty(ClinicalSpecialty $specialty, array $data): ClinicalSpecialty
    {
        $updates = [];
        foreach (['name_en', 'name_ku', 'name_ar', 'description_ku', 'description_ar', 'description_en'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field] === null ? null : HtmlSanitizer::plain($data[$field], $field === 'name_en' || $field === 'name_ku' || $field === 'name_ar' ? 140 : 2000);
            }
        }
        if (array_key_exists('slug', $data) && $data['slug'] && $data['slug'] !== $specialty->slug) {
            if (ClinicalSpecialty::where('slug', $data['slug'])->where('id', '!=', $specialty->id)->exists()) {
                throw ValidationException::withMessages(['slug' => ['A specialty with that slug already exists.']]);
            }
            $updates['slug'] = $data['slug'];
        }
        if (array_key_exists('required_sections', $data)) {
            $updates['required_sections'] = $data['required_sections'];
        }
        if (array_key_exists('position', $data)) {
            $updates['position'] = (int) $data['position'];
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }

        $specialty->update($updates);

        return $specialty->fresh();
    }

    public function deleteSpecialty(ClinicalSpecialty $specialty): void
    {
        if ($specialty->cases()->exists()) {
            throw ValidationException::withMessages(['specialty' => ['This specialty is in use. Deactivate it instead of deleting it.']]);
        }

        $specialty->delete();
    }

    public function reorderSpecialties(array $ids): void
    {
        $this->reorder(ClinicalSpecialty::class, $ids);
    }

    public function createCategory(array $data): ClinicalCategory
    {
        $slug = $data['slug'] ?? Str::slug($data['name_en']) ?: 'category';
        if (ClinicalCategory::where('slug', $slug)->exists()) {
            throw ValidationException::withMessages(['slug' => ['A category with that slug already exists.']]);
        }

        return ClinicalCategory::create([
            'slug' => $slug,
            'name_en' => HtmlSanitizer::plain($data['name_en'], 140),
            'name_ku' => isset($data['name_ku']) ? HtmlSanitizer::plain($data['name_ku'], 140) : null,
            'name_ar' => isset($data['name_ar']) ? HtmlSanitizer::plain($data['name_ar'], 140) : null,
            'description_ku' => isset($data['description_ku']) ? HtmlSanitizer::plain($data['description_ku'], 2000) : null,
            'description_ar' => isset($data['description_ar']) ? HtmlSanitizer::plain($data['description_ar'], 2000) : null,
            'description_en' => isset($data['description_en']) ? HtmlSanitizer::plain($data['description_en'], 2000) : null,
            'position' => $data['position'] ?? ((int) ClinicalCategory::max('position') + 1),
            'is_active' => $data['is_active'] ?? true,
        ]);
    }

    public function updateCategory(ClinicalCategory $category, array $data): ClinicalCategory
    {
        $updates = [];
        foreach (['name_en', 'name_ku', 'name_ar', 'description_ku', 'description_ar', 'description_en'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field] === null ? null : HtmlSanitizer::plain($data[$field], in_array($field, ['name_en', 'name_ku', 'name_ar'], true) ? 140 : 2000);
            }
        }
        if (array_key_exists('slug', $data) && $data['slug'] && $data['slug'] !== $category->slug) {
            if (ClinicalCategory::where('slug', $data['slug'])->where('id', '!=', $category->id)->exists()) {
                throw ValidationException::withMessages(['slug' => ['A category with that slug already exists.']]);
            }
            $updates['slug'] = $data['slug'];
        }
        if (array_key_exists('position', $data)) {
            $updates['position'] = (int) $data['position'];
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }

        $category->update($updates);

        return $category->fresh();
    }

    public function deleteCategory(ClinicalCategory $category): void
    {
        if ($category->cases()->exists()) {
            throw ValidationException::withMessages(['category' => ['This category is in use. Deactivate it instead of deleting it.']]);
        }

        $category->delete();
    }

    public function reorderCategories(array $ids): void
    {
        $this->reorder(ClinicalCategory::class, $ids);
    }

    public function createTag(array $data): ClinicalTag
    {
        $name = HtmlSanitizer::plain($data['name_en'], 120);
        $slug = $data['slug'] ?? (Str::slug($name) ?: 'tag');

        if ($slug === '' || ClinicalTag::where('slug', $slug)->orWhereRaw('LOWER(name_en) = ?', [mb_strtolower($name)])->exists()) {
            throw ValidationException::withMessages(['name_en' => ['A tag with that name already exists.']]);
        }

        return ClinicalTag::create([
            'slug' => $slug,
            'name_en' => $name,
            'name_ku' => isset($data['name_ku']) ? HtmlSanitizer::plain($data['name_ku'], 120) : null,
            'name_ar' => isset($data['name_ar']) ? HtmlSanitizer::plain($data['name_ar'], 120) : null,
        ]);
    }

    public function updateTag(ClinicalTag $tag, array $data): ClinicalTag
    {
        $updates = [];
        foreach (['name_en', 'name_ku', 'name_ar'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field] === null ? null : HtmlSanitizer::plain($data[$field], 120);
            }
        }
        if (array_key_exists('name_en', $updates)) {
            $duplicate = ClinicalTag::where('id', '!=', $tag->id)
                ->whereRaw('LOWER(name_en) = ?', [mb_strtolower((string) $updates['name_en'])])
                ->exists();
            if ($duplicate) {
                throw ValidationException::withMessages(['name_en' => ['A tag with that name already exists.']]);
            }
        }
        if (array_key_exists('slug', $data) && $data['slug'] && $data['slug'] !== $tag->slug) {
            if (ClinicalTag::where('slug', $data['slug'])->where('id', '!=', $tag->id)->exists()) {
                throw ValidationException::withMessages(['slug' => ['A tag with that slug already exists.']]);
            }
            $updates['slug'] = $data['slug'];
        }

        $tag->update($updates);

        return $tag->fresh();
    }

    public function deleteTag(ClinicalTag $tag): void
    {
        DB::transaction(function () use ($tag) {
            $tag->cases()->detach();
            $tag->delete();
        });
    }

    // ----- Settings -----

    public function settings(): array
    {
        return [
            'allowStudentAuthoring' => $this->cases->studentAuthoringEnabled(),
            'defaultRequiredSections' => PlatformSetting::getValue('cases.default_required_sections', config('clinical.default_required_sections', ['overview', 'diagnostics', 'learning_points'])),
            'availableSections' => ClinicalCase::SECTION_KEYS,
            'availableDifficulties' => ClinicalCase::DIFFICULTIES,
            'mediaTypes' => ClinicalCaseImage::MEDIA_TYPES,
        ];
    }

    public function updateSettings(User $user, array $data): array
    {
        if (array_key_exists('allow_student_authoring', $data)) {
            PlatformSetting::setValue('cases.allow_student_authoring', filter_var($data['allow_student_authoring'], FILTER_VALIDATE_BOOLEAN));
        }
        if (array_key_exists('default_required_sections', $data)) {
            $sections = collect($data['default_required_sections'])
                ->filter(fn ($s) => in_array($s, ClinicalCase::SECTION_KEYS, true))
                ->unique()->values()->all();
            PlatformSetting::setValue('cases.default_required_sections', $sections);
        }

        $this->audit->log('clinical.settings_updated', null, 'Clinical education settings updated.', $data, $user->id);

        return $this->settings();
    }

    // ----- Helpers -----

    private function reorder(string $modelClass, array $ids): void
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $all = $modelClass::pluck('id')->map(fn ($id) => (int) $id)->all();

        if (count($ids) !== count($all) || array_diff($ids, $all) !== [] || array_diff($all, $ids) !== []) {
            throw ValidationException::withMessages(['ids' => ['The provided order does not match the existing items.']]);
        }

        DB::transaction(function () use ($modelClass, $ids) {
            foreach ($ids as $index => $id) {
                $modelClass::whereKey($id)->update(['position' => $index + 1]);
            }
        });
    }
}
