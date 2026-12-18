<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClinicalCaseImage extends Model
{
    public const STATUS_ACTIVE = 'active';

    public const STATUS_REMOVED = 'removed';

    public const MEDIA_TYPES = [
        'intraoral_photo', 'extraoral_photo', 'periapical_radiograph', 'panoramic_radiograph',
        'bitewing', 'cbct', 'dental_model', 'procedure_photo', 'illustration', 'diagram',
    ];

    protected $fillable = [
        'clinical_case_id', 'step_id', 'path', 'thumbnail_path', 'media_type', 'caption',
        'description', 'stage', 'position', 'width', 'height', 'size_bytes', 'mime', 'status',
        'removed_by', 'removed_at',
    ];

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'width' => 'integer',
            'height' => 'integer',
            'size_bytes' => 'integer',
            'removed_at' => 'datetime',
        ];
    }

    public function clinicalCase(): BelongsTo
    {
        return $this->belongsTo(ClinicalCase::class);
    }

    public function step(): BelongsTo
    {
        return $this->belongsTo(ClinicalCaseStep::class, 'step_id');
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE;
    }
}
