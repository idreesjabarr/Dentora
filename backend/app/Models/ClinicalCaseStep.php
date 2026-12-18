<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ClinicalCaseStep extends Model
{
    protected $fillable = ['clinical_case_id', 'title', 'description', 'position'];

    protected function casts(): array
    {
        return ['position' => 'integer'];
    }

    public function clinicalCase(): BelongsTo
    {
        return $this->belongsTo(ClinicalCase::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ClinicalCaseImage::class, 'step_id')->orderBy('position')->orderBy('id');
    }
}
