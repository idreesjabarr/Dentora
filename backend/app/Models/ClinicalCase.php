<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ClinicalCase extends Model
{
    public const STATUS_DRAFT = 'draft';

    public const STATUS_SUBMITTED = 'submitted';

    public const STATUS_UNDER_REVIEW = 'under_review';

    public const STATUS_REVISION_REQUESTED = 'revision_requested';

    public const STATUS_APPROVED = 'approved';

    public const STATUS_PUBLISHED = 'published';

    public const STATUS_REJECTED = 'rejected';

    public const STATUS_ARCHIVED = 'archived';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_SUBMITTED,
        self::STATUS_UNDER_REVIEW,
        self::STATUS_REVISION_REQUESTED,
        self::STATUS_APPROVED,
        self::STATUS_PUBLISHED,
        self::STATUS_REJECTED,
        self::STATUS_ARCHIVED,
    ];

    /** Statuses in which an author may edit the case content. */
    public const AUTHOR_EDITABLE_STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_REVISION_REQUESTED,
        self::STATUS_REJECTED,
    ];

    public const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];

    public const LANGUAGES = ['ku', 'ar', 'en'];

    /** Section keys used for publication requirements and the wizard. */
    public const SECTION_KEYS = [
        'overview', 'chief_complaint', 'history', 'examination', 'diagnostics',
        'treatment_planning', 'procedure', 'outcome', 'discussion', 'references', 'learning_points',
    ];

    protected $fillable = [
        'author_id', 'specialty_id', 'category_id', 'status', 'language',
        'title_ku', 'title_ar', 'title_en', 'summary_ku', 'summary_ar', 'summary_en',
        'diagnosis', 'keywords', 'difficulty',
        'overview', 'chief_complaint', 'history', 'examination', 'diagnostics',
        'treatment_planning', 'outcome', 'discussion', 'learning_points', 'references',
        'consent_confirmed', 'consent_confirmed_at', 'is_featured',
        'views_count', 'bookmarks_count', 'comments_count',
        'submitted_at', 'approved_at', 'published_at', 'archived_at',
    ];

    protected function casts(): array
    {
        return [
            'examination' => 'array',
            'diagnostics' => 'array',
            'treatment_planning' => 'array',
            'outcome' => 'array',
            'learning_points' => 'array',
            'references' => 'array',
            'consent_confirmed' => 'boolean',
            'consent_confirmed_at' => 'datetime',
            'is_featured' => 'boolean',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
            'published_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    // ----- Relations -----

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function specialty(): BelongsTo
    {
        return $this->belongsTo(ClinicalSpecialty::class, 'specialty_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ClinicalCategory::class, 'category_id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(ClinicalTag::class, 'clinical_case_tag', 'clinical_case_id', 'clinical_tag_id')->withTimestamps();
    }

    public function steps(): HasMany
    {
        return $this->hasMany(ClinicalCaseStep::class)->orderBy('position')->orderBy('id');
    }

    public function images(): HasMany
    {
        return $this->hasMany(ClinicalCaseImage::class)->orderBy('position')->orderBy('id');
    }

    public function activeImages(): HasMany
    {
        return $this->images()->where('status', ClinicalCaseImage::STATUS_ACTIVE);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(ClinicalCaseReview::class)->orderBy('created_at')->orderBy('id');
    }

    public function reviewerAssignments(): HasMany
    {
        return $this->hasMany(ClinicalCaseReviewer::class);
    }

    public function reviewers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'clinical_case_reviewers', 'clinical_case_id', 'reviewer_id')->withPivot(['assigned_by'])->withTimestamps();
    }

    public function bookmarks(): HasMany
    {
        return $this->hasMany(ClinicalCaseBookmark::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(ClinicalCaseComment::class);
    }

    public function viewEvents(): HasMany
    {
        return $this->hasMany(ClinicalCaseViewEvent::class);
    }

    // ----- Scopes & helpers -----

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    public function isPublished(): bool
    {
        return $this->status === self::STATUS_PUBLISHED;
    }

    public function isAuthorEditable(): bool
    {
        return in_array($this->status, self::AUTHOR_EDITABLE_STATUSES, true);
    }

    public function statusLabel(): string
    {
        return str_replace('_', ' ', $this->status);
    }

    /** Content-language title with fallback to the other authored languages. */
    public function titleFor(?string $locale = null): string
    {
        $locale ??= app()->getLocale();
        $order = match ($locale) {
            'ar' => [$this->title_ar, $this->title_en, $this->title_ku],
            'en' => [$this->title_en, $this->title_ku, $this->title_ar],
            default => [$this->title_ku, $this->title_en, $this->title_ar],
        };

        foreach ($order as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '') {
                return $candidate;
            }
        }

        return '';
    }

    public function titles(): array
    {
        return [
            'ku' => $this->title_ku,
            'ar' => $this->title_ar,
            'en' => $this->title_en,
        ];
    }

    public function summaries(): array
    {
        return [
            'ku' => $this->summary_ku,
            'ar' => $this->summary_ar,
            'en' => $this->summary_en,
        ];
    }

    public function summaryFor(?string $locale = null): ?string
    {
        $locale ??= app()->getLocale();
        $order = match ($locale) {
            'ar' => [$this->summary_ar, $this->summary_en, $this->summary_ku],
            'en' => [$this->summary_en, $this->summary_ku, $this->summary_ar],
            default => [$this->summary_ku, $this->summary_en, $this->summary_ar],
        };

        foreach ($order as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '') {
                return $candidate;
            }
        }

        return null;
    }

    /** Reading time in minutes, computed from every text section at 200 words/minute. */
    public function readingMinutes(): int
    {
        $text = implode(' ', [
            strip_tags((string) $this->overview),
            strip_tags((string) $this->chief_complaint),
            strip_tags((string) $this->history),
            strip_tags((string) $this->discussion),
            json_encode($this->examination ?? [], JSON_UNESCAPED_UNICODE) ?: '',
            json_encode($this->diagnostics ?? [], JSON_UNESCAPED_UNICODE) ?: '',
            json_encode($this->treatment_planning ?? [], JSON_UNESCAPED_UNICODE) ?: '',
            json_encode($this->outcome ?? [], JSON_UNESCAPED_UNICODE) ?: '',
        ]);
        $words = preg_split('/\s+/u', trim($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return max(1, (int) ceil(count($words) / 200));
    }

    /** The sections that currently hold content. */
    public function presentSections(): array
    {
        $present = [];

        foreach ([
            'overview' => $this->overview,
            'chief_complaint' => $this->chief_complaint,
            'history' => $this->history,
            'examination' => $this->examination,
            'diagnostics' => $this->diagnostics,
            'treatment_planning' => $this->treatment_planning,
            'outcome' => $this->outcome,
            'discussion' => $this->discussion,
            'learning_points' => $this->learning_points,
            'references' => $this->references,
        ] as $key => $value) {
            if (is_array($value) ? count(array_filter($value, fn ($item) => ! empty($item))) > 0 : trim(strip_tags((string) $value)) !== '') {
                $present[] = $key;
            }
        }

        if ($this->steps()->exists()) {
            $present[] = 'procedure';
        }

        return $present;
    }
}
