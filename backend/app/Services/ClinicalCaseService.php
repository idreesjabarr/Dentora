<?php

namespace App\Services;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseBookmark;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseImage;
use App\Models\ClinicalCaseReport;
use App\Models\ClinicalCaseStep;
use App\Models\ClinicalCaseViewEvent;
use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\ClinicalTag;
use App\Models\ModerationAction;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Support\HtmlSanitizer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class ClinicalCaseService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    // ----- Authorization helpers -----

    public function studentAuthoringEnabled(): bool
    {
        $value = PlatformSetting::getValue('cases.allow_student_authoring', config('clinical.allow_student_authoring', false));

        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }

    public function requiredSectionsFor(ClinicalCase $case): array
    {
        $specialty = $case->specialty;
        if ($specialty && is_array($specialty->required_sections) && count($specialty->required_sections) > 0) {
            return $specialty->required_sections;
        }

        $default = PlatformSetting::getValue('cases.default_required_sections', config('clinical.default_required_sections', ['overview', 'diagnostics', 'learning_points']));

        return is_array($default) ? $default : ['overview', 'diagnostics', 'learning_points'];
    }

    public function canAuthor(User $user): bool
    {
        if ($user->hasPermission('cases.author') || $user->hasPermission('cases.manage_all')) {
            return true;
        }

        if ($user->account_type === 'student' && $this->studentAuthoringEnabled()) {
            return true;
        }

        return $user->hasRole('student') && $this->studentAuthoringEnabled();
    }

    // ----- Taxonomy (public read) -----

    public function listSpecialties(bool $onlyActive = true)
    {
        $query = ClinicalSpecialty::query()->orderBy('position')->orderBy('id');
        if ($onlyActive) {
            $query->where('is_active', true);
        }

        $specialties = $query->withCount(['cases as published_cases_count' => fn ($q) => $q->where('status', ClinicalCase::STATUS_PUBLISHED)])->get();

        return $specialties->map(fn (ClinicalSpecialty $s) => [
            'id' => $s->id,
            'slug' => $s->slug,
            'name' => $s->nameFor(),
            'labels' => $s->labels(),
            'descriptions' => $s->descriptions(),
            'position' => $s->position,
            'isActive' => $s->is_active,
            'requiredSections' => $s->required_sections,
            'casesCount' => (int) $s->published_cases_count,
        ])->values();
    }

    public function listCategories(bool $onlyActive = true)
    {
        $query = ClinicalCategory::query()->orderBy('position')->orderBy('id');
        if ($onlyActive) {
            $query->where('is_active', true);
        }

        $categories = $query->withCount(['cases as published_cases_count' => fn ($q) => $q->where('status', ClinicalCase::STATUS_PUBLISHED)])->get();

        return $categories->map(fn (ClinicalCategory $c) => [
            'id' => $c->id,
            'slug' => $c->slug,
            'name' => $c->nameFor(),
            'labels' => $c->labels(),
            'position' => $c->position,
            'isActive' => $c->is_active,
            'casesCount' => (int) $c->published_cases_count,
        ])->values();
    }

    public function listTags()
    {
        $tags = ClinicalTag::query()
            ->withCount(['cases as published_cases_count' => fn ($q) => $q->where('status', ClinicalCase::STATUS_PUBLISHED)])
            ->orderBy('name_en')
            ->get();

        return $tags->map(fn (ClinicalTag $t) => [
            'id' => $t->id,
            'slug' => $t->slug,
            'name' => $t->nameFor(),
            'labels' => $t->labels(),
            'casesCount' => (int) $t->published_cases_count,
        ])->values();
    }

    // ----- Library (public) -----

    public function listPublished(array $filters, ?User $user = null): LengthAwarePaginator
    {
        return $this->buildQuery($filters, $user)
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    private function buildQuery(array $filters, ?User $user = null)
    {
        $query = ClinicalCase::query()
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->withCount(['activeImages'])
            ->when($user, fn ($q) => $q->withExists(['bookmarks as bookmarked_by_me' => fn ($b) => $b->where('user_id', $user->id)]));

        $status = $filters['status'] ?? null;
        if ($status && $status !== 'published') {
            if ($user && ($user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish'))) {
                $query->where('status', $status);
            } elseif ($user) {
                $query->where('status', $status)->where('author_id', $user->id);
            } else {
                // Guests can never filter for unpublished content.
                $query->whereRaw('1 = 0');
            }
        } else {
            $query->where('status', ClinicalCase::STATUS_PUBLISHED);
        }

        $this->applyCommonFilters($query, $filters);

        $sort = $filters['sort'] ?? 'latest';
        match ($sort) {
            'popular' => $query->orderByDesc('views_count')->orderByDesc('published_at')->orderByDesc('id'),
            'oldest' => $query->orderBy('published_at')->orderBy('id'),
            'discussed' => $query->orderByDesc('comments_count')->orderByDesc('id'),
            default => $query->orderByDesc('published_at')->orderByDesc('id'),
        };

        return $query;
    }

    private function applyCommonFilters($query, array $filters): void
    {
        $query
            ->when($filters['specialty'] ?? null, fn ($q, $slug) => $q->whereHas('specialty', fn ($s) => $s->where('slug', $slug)))
            ->when($filters['category'] ?? null, fn ($q, $slug) => $q->whereHas('category', fn ($c) => $c->where('slug', $slug)))
            ->when($filters['difficulty'] ?? null, fn ($q, $d) => $q->where('difficulty', $d))
            ->when($filters['language'] ?? null, fn ($q, $l) => $q->where('language', $l))
            ->when($filters['tag'] ?? null, fn ($q, $slug) => $q->whereHas('tags', fn ($t) => $t->where('slug', $slug)))
            ->when($filters['author'] ?? null, function ($q, $author) {
                if (is_numeric($author)) {
                    $q->where('author_id', (int) $author);

                    return;
                }
                $q->whereHas('author', fn ($a) => $a->where('name', 'ilike', '%'.$author.'%')
                    ->orWhereHas('profile', fn ($p) => $p->where('username', $author)));
            })
            ->when($filters['date_from'] ?? null, fn ($q, $date) => $q->whereDate('published_at', '>=', $date))
            ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->whereDate('published_at', '<=', $date));

        if (! empty($filters['q'])) {
            $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $filters['q'])).'%';
            $query->where(function ($inner) use ($like) {
                $inner->whereRaw('LOWER(title_ku) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(title_ar) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(diagnosis) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(keywords) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(summary_ku) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(summary_ar) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(summary_en) LIKE ?', [$like])
                    ->orWhereHas('tags', function ($t) use ($like) {
                        $t->whereRaw('LOWER(clinical_tags.name_en) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(clinical_tags.name_ku) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(clinical_tags.name_ar) LIKE ?', [$like]);
                    })
                    ->orWhereHas('author', fn ($a) => $a->whereRaw('LOWER(name) LIKE ?', [$like]))
                    ->orWhereHas('specialty', function ($s) use ($like) {
                        $s->whereRaw('LOWER(name_en) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(name_ku) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(name_ar) LIKE ?', [$like]);
                    });
            });
        }
    }

    public function featured(int $limit = 6)
    {
        return ClinicalCase::query()
            ->published()
            ->where('is_featured', true)
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->withCount('activeImages')
            ->orderByDesc('published_at')
            ->limit($limit)
            ->get();
    }

    public function popular(int $limit = 6)
    {
        return ClinicalCase::query()
            ->published()
            ->where('views_count', '>', 0)
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->withCount('activeImages')
            ->orderByDesc('views_count')
            ->orderByDesc('published_at')
            ->limit($limit)
            ->get();
    }

    public function recent(int $limit = 6)
    {
        return ClinicalCase::query()
            ->published()
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->withCount('activeImages')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get();
    }

    public function findForUser(?User $user, int $id): ClinicalCase
    {
        $case = ClinicalCase::query()
            ->with([
                'author.profile', 'specialty', 'category', 'tags',
                'steps' => fn ($q) => $q->orderBy('position')->orderBy('id'),
                'activeImages',
            ])
            ->withCount(['activeImages'])
            ->findOrFail($id);

        $allowed = $user ? Gate::forUser($user)->allows('view', $case) : Gate::allows('view', $case);
        if (! $allowed) {
            abort(404);
        }

        if ($user) {
            $case->loadExists(['bookmarks as bookmarked_by_me' => fn ($q) => $q->where('user_id', $user->id)]);
        }

        return $case;
    }

    public function recordView(?User $user, ClinicalCase $case, string $ip): int
    {
        if (! $case->isPublished()) {
            return (int) $case->views_count;
        }

        $viewerHash = $user
            ? 'u:'.$user->id
            : 'g:'.hash_hmac('sha256', $ip, (string) config('app.key'));

        $window = now()->subHours((int) config('clinical.view_dedup_hours', 6));

        $recent = ClinicalCaseViewEvent::query()
            ->where('clinical_case_id', $case->id)
            ->where('created_at', '>=', $window)
            ->where('viewer_hash', $viewerHash)
            ->exists();

        if (! $recent) {
            DB::transaction(function () use ($case, $user, $viewerHash) {
                ClinicalCaseViewEvent::create([
                    'clinical_case_id' => $case->id,
                    'user_id' => $user?->id,
                    'viewer_hash' => $viewerHash,
                    'created_at' => now(),
                ]);
                ClinicalCase::whereKey($case->id)->increment('views_count');
            });
        }

        return (int) ClinicalCase::whereKey($case->id)->value('views_count');
    }

    public function recentlyViewed(User $user, int $limit = 6): array
    {
        $ids = ClinicalCaseViewEvent::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->limit(100)
            ->pluck('clinical_case_id')
            ->unique()
            ->take($limit)
            ->values();

        if ($ids->isEmpty()) {
            return [];
        }

        $cases = ClinicalCase::query()
            ->published()
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->whereIn('id', $ids->all())
            ->get()
            ->keyBy('id');

        return $ids->map(fn ($id) => $cases->get($id))->filter()->values()->all();
    }

    // ----- Authoring -----

    public function listMine(User $user, array $filters): LengthAwarePaginator
    {
        return ClinicalCase::query()
            ->with(['specialty', 'category', 'tags', 'activeImages'])
            ->withCount('activeImages')
            ->where('author_id', $user->id)
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['specialty'] ?? null, fn ($q, $slug) => $q->whereHas('specialty', fn ($s) => $s->where('slug', $slug)))
            ->when($filters['q'] ?? null, function ($q, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $q->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title_ku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_ar) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(diagnosis) LIKE ?', [$like]);
                });
            })
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    public function authorStats(User $user): array
    {
        $base = ClinicalCase::where('author_id', $user->id);
        $byStatus = (clone $base)->selectRaw('status, COUNT(*) as aggregate')->groupBy('status')->pluck('aggregate', 'status');

        return [
            'total' => (int) (clone $base)->count(),
            'byStatus' => collect(ClinicalCase::STATUSES)->mapWithKeys(fn ($s) => [$s => (int) ($byStatus[$s] ?? 0)])->all(),
            'published' => (int) ($byStatus[ClinicalCase::STATUS_PUBLISHED] ?? 0),
            'drafts' => (int) ($byStatus[ClinicalCase::STATUS_DRAFT] ?? 0),
            'pending' => (int) (($byStatus[ClinicalCase::STATUS_SUBMITTED] ?? 0) + ($byStatus[ClinicalCase::STATUS_UNDER_REVIEW] ?? 0)),
            'approved' => (int) ($byStatus[ClinicalCase::STATUS_APPROVED] ?? 0),
            'revisionRequested' => (int) ($byStatus[ClinicalCase::STATUS_REVISION_REQUESTED] ?? 0),
            'rejected' => (int) ($byStatus[ClinicalCase::STATUS_REJECTED] ?? 0),
            'archived' => (int) ($byStatus[ClinicalCase::STATUS_ARCHIVED] ?? 0),
            'totalViews' => (int) (clone $base)->sum('views_count'),
            'bookmarks' => ClinicalCaseBookmark::whereIn('clinical_case_id', (clone $base)->select('id'))->count(),
        ];
    }

    public function createDraft(User $user, array $data): ClinicalCase
    {
        if (! $this->canAuthor($user)) {
            throw new AccessDeniedHttpException('Your account is not permitted to author clinical cases.');
        }

        $case = DB::transaction(function () use ($user, $data) {
            $case = ClinicalCase::create([
                'author_id' => $user->id,
                'status' => ClinicalCase::STATUS_DRAFT,
                'language' => $data['language'] ?? 'ku',
                'title_ku' => $this->cleanTitle($data['title_ku'] ?? null),
                'title_ar' => $this->cleanTitle($data['title_ar'] ?? null),
                'title_en' => $this->cleanTitle($data['title_en'] ?? null),
                'summary_ku' => $this->cleanText($data['summary_ku'] ?? null, 2000),
                'summary_ar' => $this->cleanText($data['summary_ar'] ?? null, 2000),
                'summary_en' => $this->cleanText($data['summary_en'] ?? null, 2000),
                'specialty_id' => $data['specialty_id'] ?? null,
                'category_id' => $data['category_id'] ?? null,
                'difficulty' => $data['difficulty'] ?? 'intermediate',
                'diagnosis' => $this->cleanText($data['diagnosis'] ?? null, 255),
                'keywords' => $this->cleanText($data['keywords'] ?? null, 500),
            ]);

            if (! empty($data['tag_ids']) && is_array($data['tag_ids'])) {
                $case->tags()->sync(array_values(array_unique(array_map('intval', $data['tag_ids']))));
            }

            $this->audit->log('clinical.case_created', $case, 'Clinical case draft created.', ['case_id' => $case->id], $user->id);

            return $case;
        });

        return $case->fresh(['author.profile', 'specialty', 'category', 'tags', 'steps', 'activeImages']);
    }

    public function updateCase(User $user, ClinicalCase $case, array $data): ClinicalCase
    {
        Gate::forUser($user)->authorize('update', $case);

        DB::transaction(function () use ($user, $case, $data) {
            $updates = [];

            foreach (['language'] as $field) {
                if (array_key_exists($field, $data) && in_array($data[$field], ClinicalCase::LANGUAGES, true)) {
                    $updates[$field] = $data[$field];
                }
            }

            foreach (['title_ku', 'title_ar', 'title_en'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $this->cleanTitle($data[$field]);
                }
            }

            foreach (['summary_ku', 'summary_ar', 'summary_en'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $this->cleanText($data[$field], 2000);
                }
            }

            if (array_key_exists('specialty_id', $data)) {
                $updates['specialty_id'] = $data['specialty_id'];
            }
            if (array_key_exists('category_id', $data)) {
                $updates['category_id'] = $data['category_id'];
            }
            if (array_key_exists('difficulty', $data) && in_array($data['difficulty'], ClinicalCase::DIFFICULTIES, true)) {
                $updates['difficulty'] = $data['difficulty'];
            }
            if (array_key_exists('diagnosis', $data)) {
                $updates['diagnosis'] = $this->cleanText($data['diagnosis'], 255);
            }
            if (array_key_exists('keywords', $data)) {
                $updates['keywords'] = $this->cleanText($data['keywords'], 500);
            }

            foreach (['overview', 'chief_complaint', 'history', 'discussion'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = HtmlSanitizer::clean($data[$field]);
                }
            }

            if (array_key_exists('examination', $data)) {
                $updates['examination'] = $this->sanitizeRichMap($data['examination'], ['extraoral', 'intraoral', 'soft_tissue', 'hard_tissue', 'periodontal', 'occlusal']);
            }
            if (array_key_exists('diagnostics', $data)) {
                $map = $this->sanitizeRichMap($data['diagnostics'], ['clinical_findings', 'radiographic_findings', 'observations', 'final_diagnosis']);
                $differential = $data['diagnostics']['differential'] ?? [];
                $map['differential'] = collect(is_array($differential) ? $differential : [])
                    ->map(fn ($item) => HtmlSanitizer::plain(is_string($item) ? $item : '', 300))
                    ->filter(fn ($item) => $item !== '')
                    ->values()->all();
                $updates['diagnostics'] = $map;
            }
            if (array_key_exists('treatment_planning', $data)) {
                $updates['treatment_planning'] = $this->sanitizeRichMap($data['treatment_planning'], ['objectives', 'options', 'rationale', 'considerations', 'limitations']);
            }
            if (array_key_exists('outcome', $data)) {
                $updates['outcome'] = $this->sanitizeRichMap($data['outcome'], ['immediate', 'followup', 'observations', 'complications']);
            }

            if (array_key_exists('learning_points', $data)) {
                $points = is_array($data['learning_points']) ? $data['learning_points'] : [];
                $updates['learning_points'] = collect($points)
                    ->map(fn ($item) => HtmlSanitizer::plain(is_string($item) ? $item : '', 1000))
                    ->filter(fn ($item) => $item !== '')
                    ->take(20)->values()->all();
            }

            if (array_key_exists('references', $data)) {
                $refs = is_array($data['references']) ? $data['references'] : [];
                $updates['references'] = collect($refs)->map(function ($ref) {
                    if (! is_array($ref)) {
                        return null;
                    }
                    $label = HtmlSanitizer::plain($ref['label'] ?? '', 200);
                    $citation = HtmlSanitizer::plain($ref['citation'] ?? '', 1000);
                    $url = is_string($ref['url'] ?? null) ? trim($ref['url']) : '';
                    $url = $url !== '' && HtmlSanitizer::isSafeUrl($url) ? $url : null;
                    if ($label === '' && $citation === '' && $url === null) {
                        return null;
                    }

                    return ['label' => $label ?: null, 'citation' => $citation ?: null, 'url' => $url];
                })->filter()->take(50)->values()->all();
            }

            if (array_key_exists('consent_confirmed', $data)) {
                $confirmed = filter_var($data['consent_confirmed'], FILTER_VALIDATE_BOOLEAN);
                $updates['consent_confirmed'] = $confirmed;
                $updates['consent_confirmed_at'] = $confirmed ? ($case->consent_confirmed_at ?? now()) : null;
            }

            if (array_key_exists('is_featured', $data) && $user->hasPermission('cases.manage_all')) {
                $updates['is_featured'] = filter_var($data['is_featured'], FILTER_VALIDATE_BOOLEAN);
            }

            if ($updates !== []) {
                $case->update($updates);
            }

            if (array_key_exists('tag_ids', $data) && is_array($data['tag_ids'])) {
                $case->tags()->sync(array_values(array_unique(array_map('intval', $data['tag_ids']))));
            }

            $this->audit->log('clinical.case_updated', $case, 'Clinical case updated.', ['case_id' => $case->id], $user->id);
        });

        return $case->fresh(['author.profile', 'specialty', 'category', 'tags', 'steps', 'activeImages']);
    }

    public function deleteCase(User $user, ClinicalCase $case): void
    {
        Gate::forUser($user)->authorize('delete', $case);

        $disk = $this->disk();
        $paths = $case->images()->get()->flatMap(fn (ClinicalCaseImage $img) => array_filter([$img->path, $img->thumbnail_path]))->all();

        DB::transaction(function () use ($user, $case) {
            $this->audit->log('clinical.case_deleted', $case, 'Clinical case deleted.', ['case_id' => $case->id], $user->id);
            $case->delete();
        });

        foreach ($paths as $path) {
            Storage::disk($disk)->delete($path);
        }
    }

    // ----- Documented procedure steps -----

    public function createStep(User $user, ClinicalCase $case, array $data): ClinicalCaseStep
    {
        Gate::forUser($user)->authorize('manageMedia', $case);

        if ($case->steps()->count() >= 60) {
            throw ValidationException::withMessages(['title' => ['This case has reached the maximum number of procedure steps.']]);
        }

        $position = $data['position'] ?? ((int) $case->steps()->max('position') + 1);

        return ClinicalCaseStep::create([
            'clinical_case_id' => $case->id,
            'title' => HtmlSanitizer::plain($data['title'] ?? '', 200),
            'description' => HtmlSanitizer::clean($data['description'] ?? ''),
            'position' => (int) $position,
        ]);
    }

    public function updateStep(User $user, ClinicalCase $case, ClinicalCaseStep $step, array $data): ClinicalCaseStep
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->assertStepBelongs($case, $step);

        $updates = [];
        if (array_key_exists('title', $data)) {
            $updates['title'] = HtmlSanitizer::plain($data['title'], 200);
        }
        if (array_key_exists('description', $data)) {
            $updates['description'] = HtmlSanitizer::clean($data['description']);
        }
        if (array_key_exists('position', $data)) {
            $updates['position'] = (int) $data['position'];
        }
        $step->update($updates);

        return $step->fresh();
    }

    public function deleteStep(User $user, ClinicalCase $case, ClinicalCaseStep $step): void
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->assertStepBelongs($case, $step);
        $step->delete();
    }

    public function reorderSteps(User $user, ClinicalCase $case, array $ids): void
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->reorderOwned(ClinicalCaseStep::class, $case, $ids);
    }

    // ----- Media -----

    public function addImage(User $user, ClinicalCase $case, UploadedFile $file, array $meta): ClinicalCaseImage
    {
        Gate::forUser($user)->authorize('manageMedia', $case);

        $maxImages = (int) config('clinical.max_images_per_case', 40);
        if ($case->activeImages()->count() >= $maxImages) {
            throw ValidationException::withMessages(['image' => ["A case may hold at most {$maxImages} images."]]);
        }

        $maxBytes = (int) config('clinical.max_image_kb', 8192) * 1024;
        if ($file->getSize() > $maxBytes) {
            throw ValidationException::withMessages(['image' => ['The image is larger than the allowed size.']]);
        }

        if (! $file->isValid()) {
            throw ValidationException::withMessages(['image' => ['The upload did not complete.']]);
        }

        // Real MIME from file content, never the client extension.
        $mime = strtolower((string) $file->getMimeType());
        $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (! isset($allowed[$mime])) {
            throw ValidationException::withMessages(['image' => ['Only JPEG, PNG or WebP images are accepted.']]);
        }

        $sourcePath = $file->getRealPath();
        $info = @getimagesize($sourcePath);
        if (! $info || empty($info[0]) || empty($info[1])) {
            throw ValidationException::withMessages(['image' => ['The file is not a valid image.']]);
        }
        if ($info[0] > (int) config('clinical.max_image_dimension', 8000) || $info[1] > (int) config('clinical.max_image_dimension', 8000)) {
            throw ValidationException::withMessages(['image' => ['The image dimensions are too large.']]);
        }

        $bytes = (string) file_get_contents($sourcePath);
        $image = @imagecreatefromstring($bytes);
        if (! $image) {
            throw ValidationException::withMessages(['image' => ['The file could not be read as an image.']]);
        }

        $width = imagesx($image);
        $height = imagesy($image);

        // Re-encode from decoded pixels: strips EXIF/XMP/IPTC metadata and any appended payloads.
        $extension = $allowed[$mime];
        $processed = $this->encodeImage($image, $extension);

        $thumbMax = (int) config('clinical.thumbnail_max_dimension', 900);
        $thumb = $this->makeThumbnail($image, $thumbMax);
        imagedestroy($image);

        $uuid = Str::uuid()->toString();
        $directory = 'clinical/'.$case->id;
        $path = $directory.'/'.$uuid.'.'.$extension;
        $thumbPath = $directory.'/'.$uuid.'_thumb.jpg';

        $disk = Storage::disk($this->disk());
        $disk->put($path, $processed);
        $disk->put($thumbPath, $thumb);

        $stepId = null;
        if (! empty($meta['step_id'])) {
            $step = ClinicalCaseStep::where('clinical_case_id', $case->id)->find((int) $meta['step_id']);
            if (! $step) {
                throw ValidationException::withMessages(['step_id' => ['The selected procedure step does not belong to this case.']]);
            }
            $stepId = $step->id;
        }

        $mediaType = in_array($meta['media_type'] ?? null, ClinicalCaseImage::MEDIA_TYPES, true)
            ? $meta['media_type']
            : 'intraoral_photo';

        $position = $meta['position'] ?? ((int) $case->images()->max('position') + 1);

        $created = ClinicalCaseImage::create([
            'clinical_case_id' => $case->id,
            'step_id' => $stepId,
            'path' => $path,
            'thumbnail_path' => $thumbPath,
            'media_type' => $mediaType,
            'caption' => isset($meta['caption']) ? HtmlSanitizer::plain($meta['caption'], 400) : null,
            'description' => isset($meta['description']) ? HtmlSanitizer::plain($meta['description'], 2000) : null,
            'stage' => isset($meta['stage']) ? HtmlSanitizer::plain($meta['stage'], 80) : null,
            'position' => (int) $position,
            'width' => $width,
            'height' => $height,
            'size_bytes' => strlen($processed),
            'mime' => $mime,
            'status' => ClinicalCaseImage::STATUS_ACTIVE,
        ]);

        $this->audit->log('clinical.case_image_uploaded', $case, 'Clinical case image uploaded.', ['case_id' => $case->id, 'image_id' => $created->id], $user->id);

        return $created;
    }

    public function updateImage(User $user, ClinicalCase $case, ClinicalCaseImage $image, array $data): ClinicalCaseImage
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->assertImageBelongs($case, $image);

        $updates = [];
        if (array_key_exists('media_type', $data) && in_array($data['media_type'], ClinicalCaseImage::MEDIA_TYPES, true)) {
            $updates['media_type'] = $data['media_type'];
        }
        if (array_key_exists('caption', $data)) {
            $updates['caption'] = $data['caption'] === null ? null : HtmlSanitizer::plain($data['caption'], 400);
        }
        if (array_key_exists('description', $data)) {
            $updates['description'] = $data['description'] === null ? null : HtmlSanitizer::plain($data['description'], 2000);
        }
        if (array_key_exists('stage', $data)) {
            $updates['stage'] = $data['stage'] === null ? null : HtmlSanitizer::plain($data['stage'], 80);
        }
        if (array_key_exists('step_id', $data)) {
            if ($data['step_id'] === null) {
                $updates['step_id'] = null;
            } else {
                $step = ClinicalCaseStep::where('clinical_case_id', $case->id)->find((int) $data['step_id']);
                if (! $step) {
                    throw ValidationException::withMessages(['step_id' => ['The selected procedure step does not belong to this case.']]);
                }
                $updates['step_id'] = $step->id;
            }
        }
        if (array_key_exists('position', $data)) {
            $updates['position'] = (int) $data['position'];
        }

        $image->update($updates);

        return $image->fresh();
    }

    public function deleteImage(User $user, ClinicalCase $case, ClinicalCaseImage $image): void
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->assertImageBelongs($case, $image);

        $disk = $this->disk();
        $paths = array_filter([$image->path, $image->thumbnail_path]);

        $image->delete();

        foreach ($paths as $path) {
            Storage::disk($disk)->delete($path);
        }

        $this->audit->log('clinical.case_image_removed', $case, 'Clinical case image removed by author.', ['case_id' => $case->id, 'image_id' => $image->id], $user->id);
    }

    public function reorderImages(User $user, ClinicalCase $case, array $ids): void
    {
        Gate::forUser($user)->authorize('manageMedia', $case);
        $this->reorderOwned(ClinicalCaseImage::class, $case, $ids, 'clinical_case_id');
    }

    /**
     * Stream data for an image the requester is allowed to see.
     *
     * @return array{image: ClinicalCaseImage, case: ClinicalCase, path: string, thumbPath: ?string, disk: string}
     */
    public function resolveImageForUser(?User $user, int $caseId, int $imageId): array
    {
        $case = $this->findForUser($user, $caseId);
        $image = ClinicalCaseImage::where('clinical_case_id', $case->id)->findOrFail($imageId);

        if ($image->status !== ClinicalCaseImage::STATUS_ACTIVE) {
            abort(404);
        }

        return [
            'image' => $image,
            'case' => $case,
            'path' => $image->path,
            'thumbPath' => $image->thumbnail_path,
            'disk' => $this->disk(),
        ];
    }

    // ----- Comments -----

    public function listComments(User $user, ClinicalCase $case, array $filters): LengthAwarePaginator
    {
        $isModerator = $user->hasPermission('cases.moderate_comments') || $user->hasPermission('cases.manage_all');

        return ClinicalCaseComment::query()
            ->with(['author.profile', 'replies' => function ($q) use ($isModerator) {
                $q->with('author.profile')->when(! $isModerator, fn ($inner) => $inner->where('status', ClinicalCaseComment::STATUS_PUBLISHED));
            }])
            ->where('clinical_case_id', $case->id)
            ->whereNull('parent_id')
            ->when(! $isModerator, fn ($q) => $q->where('status', ClinicalCaseComment::STATUS_PUBLISHED))
            ->orderBy('created_at')->orderBy('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function createComment(User $user, ClinicalCase $case, array $data): ClinicalCaseComment
    {
        if (! $case->isPublished()) {
            throw new AccessDeniedHttpException('This case is not open for discussion.');
        }

        $body = HtmlSanitizer::plain($data['body'] ?? '', (int) config('clinical.comment_max_length', 2000));
        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write a comment before sending.']]);
        }

        $parentId = null;
        if (! empty($data['parent_id'])) {
            $parent = ClinicalCaseComment::where('clinical_case_id', $case->id)->find((int) $data['parent_id']);
            if (! $parent || $parent->status !== ClinicalCaseComment::STATUS_PUBLISHED) {
                throw ValidationException::withMessages(['parent_id' => ['The comment you are replying to is not available.']]);
            }
            $parentId = $parent->parent_id ?? $parent->id;
        }

        $comment = DB::transaction(function () use ($user, $case, $body, $parentId) {
            $comment = ClinicalCaseComment::create([
                'clinical_case_id' => $case->id,
                'user_id' => $user->id,
                'parent_id' => $parentId,
                'body' => $body,
                'status' => ClinicalCaseComment::STATUS_PUBLISHED,
            ]);

            $this->refreshCommentCount($case);
            $this->audit->log('clinical.case_comment_created', $comment, 'Clinical case comment added.', ['case_id' => $case->id, 'comment_id' => $comment->id], $user->id);

            return $comment;
        });

        if ((int) $case->author_id !== (int) $user->id) {
            $author = User::find($case->author_id);
            if ($author) {
                $this->notifications->send($author, 'clinical_case', 'New discussion comment', 'A new comment was posted on your clinical case.', '/cases/'.$case->id, ['caseId' => $case->id, 'commentId' => $comment->id]);
            }
        }

        return $comment->fresh(['author.profile']);
    }

    public function updateComment(User $user, ClinicalCaseComment $comment, array $data): ClinicalCaseComment
    {
        Gate::forUser($user)->authorize('update', $comment);

        $body = HtmlSanitizer::plain($data['body'] ?? '', (int) config('clinical.comment_max_length', 2000));
        if ($body === '') {
            throw ValidationException::withMessages(['body' => ['Write a comment before sending.']]);
        }

        $comment->update(['body' => $body, 'edited_at' => now()]);

        return $comment->fresh(['author.profile']);
    }

    public function deleteComment(User $user, ClinicalCaseComment $comment): void
    {
        Gate::forUser($user)->authorize('delete', $comment);

        $case = $comment->clinicalCase;
        $isModeratorAction = (int) $comment->user_id !== (int) $user->id;

        DB::transaction(function () use ($user, $comment, $case, $isModeratorAction) {
            if ($isModeratorAction) {
                ModerationAction::create([
                    'moderator_id' => $user->id,
                    'action' => 'case_comment_deleted',
                    'target_type' => 'clinical_case_comment',
                    'target_id' => $comment->id,
                    'target_user_id' => $comment->user_id,
                    'reason' => 'Deleted by moderator',
                    'created_at' => now(),
                ]);
            }
            $this->audit->log('clinical.case_comment_deleted', $comment, 'Clinical case comment deleted.', ['comment_id' => $comment->id], $user->id);
            $comment->delete();
            if ($case) {
                $this->refreshCommentCount($case);
            }
        });
    }

    public function reportContent(User $user, array $data): ClinicalCaseReport
    {
        $type = $data['target_type'];
        if ($type === 'case') {
            $target = ClinicalCase::findOrFail((int) $data['target_id']);
            if (! $target->isPublished() && (int) $target->author_id !== (int) $user->id) {
                abort(404);
            }
            if ((int) $target->author_id === (int) $user->id) {
                throw ValidationException::withMessages(['target_id' => ['You cannot report your own case.']]);
            }
        } else {
            $target = ClinicalCaseComment::with('clinicalCase')->findOrFail((int) $data['target_id']);
            if ((int) $target->user_id === (int) $user->id) {
                throw ValidationException::withMessages(['target_id' => ['You cannot report your own comment.']]);
            }
        }

        $existing = ClinicalCaseReport::where('reporter_id', $user->id)
            ->where('status', ClinicalCaseReport::STATUS_OPEN)
            ->when(
                $type === 'case',
                fn ($q) => $q->where('clinical_case_id', $target->id)->whereNull('comment_id'),
                fn ($q) => $q->where('comment_id', $target->id)
            )
            ->exists();

        if ($existing) {
            throw ValidationException::withMessages(['target_id' => ['You already reported this content. Our team will review it.']]);
        }

        $report = ClinicalCaseReport::create([
            'reporter_id' => $user->id,
            'clinical_case_id' => $type === 'case' ? $target->id : $target->clinical_case_id,
            'comment_id' => $type === 'comment' ? $target->id : null,
            'reason' => $data['reason'],
            'details' => HtmlSanitizer::plain($data['details'] ?? '', 2000) ?: null,
            'status' => ClinicalCaseReport::STATUS_OPEN,
        ]);

        $this->audit->log('clinical.case_reported', $report, 'Clinical content reported.', ['type' => $type, 'id' => $target->id, 'reason' => $report->reason], $user->id);

        return $report;
    }

    // ----- Bookmarks -----

    public function bookmark(User $user, ClinicalCase $case): array
    {
        if (! $case->isPublished()) {
            throw new AccessDeniedHttpException('Only published cases can be saved.');
        }

        DB::transaction(function () use ($user, $case) {
            ClinicalCaseBookmark::firstOrCreate(['clinical_case_id' => $case->id, 'user_id' => $user->id]);
            ClinicalCase::whereKey($case->id)->update(['bookmarks_count' => $case->bookmarks()->count()]);
        });

        return ['bookmarked' => true, 'bookmarksCount' => (int) $case->fresh()->bookmarks_count];
    }

    public function unbookmark(User $user, ClinicalCase $case): array
    {
        DB::transaction(function () use ($user, $case) {
            ClinicalCaseBookmark::where('clinical_case_id', $case->id)->where('user_id', $user->id)->delete();
            ClinicalCase::whereKey($case->id)->update(['bookmarks_count' => $case->bookmarks()->count()]);
        });

        return ['bookmarked' => false, 'bookmarksCount' => (int) $case->fresh()->bookmarks_count];
    }

    public function listBookmarks(User $user, array $filters): LengthAwarePaginator
    {
        return ClinicalCase::query()
            ->published()
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
            ->withCount('activeImages')
            ->whereIn('id', ClinicalCaseBookmark::where('user_id', $user->id)->select('clinical_case_id'))
            ->when($filters['specialty'] ?? null, fn ($q, $slug) => $q->whereHas('specialty', fn ($s) => $s->where('slug', $slug)))
            ->when($filters['q'] ?? null, function ($q, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $q->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title_ku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_ar) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(diagnosis) LIKE ?', [$like]);
                });
            })
            ->orderByDesc(
                ClinicalCaseBookmark::select('created_at')
                    ->whereColumn('clinical_case_id', 'clinical_cases.id')
                    ->where('user_id', $user->id)
                    ->limit(1)
            )
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    // ----- Helpers -----

    private function refreshCommentCount(ClinicalCase $case): void
    {
        ClinicalCase::whereKey($case->id)->update([
            'comments_count' => ClinicalCaseComment::where('clinical_case_id', $case->id)
                ->where('status', ClinicalCaseComment::STATUS_PUBLISHED)
                ->count(),
        ]);
    }

    private function assertStepBelongs(ClinicalCase $case, ClinicalCaseStep $step): void
    {
        if ((int) $step->clinical_case_id !== (int) $case->id) {
            abort(404);
        }
    }

    private function assertImageBelongs(ClinicalCase $case, ClinicalCaseImage $image): void
    {
        if ((int) $image->clinical_case_id !== (int) $case->id) {
            abort(404);
        }
    }

    private function reorderOwned(string $modelClass, ClinicalCase $case, array $ids, string $foreignKey = 'clinical_case_id'): void
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $owned = $modelClass::where($foreignKey, $case->id)->pluck('id')->all();

        if (count($ids) !== count($owned) || array_diff($ids, $owned) !== [] || array_diff($owned, $ids) !== []) {
            throw ValidationException::withMessages(['ids' => ['The provided order does not match the items of this case.']]);
        }

        DB::transaction(function () use ($modelClass, $ids, $foreignKey, $case) {
            foreach ($ids as $index => $id) {
                $modelClass::where($foreignKey, $case->id)->whereKey($id)->update(['position' => $index + 1]);
            }
        });
    }

    private function cleanTitle(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $clean = HtmlSanitizer::plain($value, 220);

        return $clean === '' ? null : $clean;
    }

    private function cleanText(?string $value, int $max): ?string
    {
        if ($value === null) {
            return null;
        }
        $clean = HtmlSanitizer::plain($value, $max);

        return $clean === '' ? null : $clean;
    }

    private function sanitizeRichMap(mixed $value, array $keys): array
    {
        $value = is_array($value) ? $value : [];
        $out = [];
        foreach ($keys as $key) {
            $field = $value[$key] ?? null;
            $out[$key] = is_string($field) ? HtmlSanitizer::clean($field) : '';
        }

        return $out;
    }

    private function encodeImage(\GdImage $image, string $extension): string
    {
        ob_start();
        match ($extension) {
            'png' => imagepng($image, null, 6),
            'webp' => imagewebp($image, null, 86),
            default => imagejpeg($image, null, 88),
        };
        $binary = (string) ob_get_clean();

        if ($binary === '') {
            throw ValidationException::withMessages(['image' => ['The image could not be processed.']]);
        }

        return $binary;
    }

    private function makeThumbnail(\GdImage $image, int $max): string
    {
        $width = imagesx($image);
        $height = imagesy($image);
        $scale = min(1, $max / max($width, $height));
        $targetW = max(1, (int) round($width * $scale));
        $targetH = max(1, (int) round($height * $scale));

        $thumb = imagecreatetruecolor($targetW, $targetH);
        $white = imagecolorallocate($thumb, 255, 255, 255);
        imagefill($thumb, 0, 0, $white);
        imagealphablending($thumb, true);
        imagecopyresampled($thumb, $image, 0, 0, 0, 0, $targetW, $targetH, $width, $height);

        ob_start();
        imagejpeg($thumb, null, 82);
        $binary = (string) ob_get_clean();
        imagedestroy($thumb);

        return $binary;
    }

    public function disk(): string
    {
        return (string) config('filesystems.clinical_disk', 'local');
    }
}
