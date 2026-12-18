<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class ClinicalTag extends Model
{
    protected $fillable = ['slug', 'name_ku', 'name_ar', 'name_en'];

    public function cases(): BelongsToMany
    {
        return $this->belongsToMany(ClinicalCase::class, 'clinical_case_tag', 'clinical_tag_id', 'clinical_case_id')->withTimestamps();
    }

    public function nameFor(?string $locale = null): string
    {
        $locale ??= app()->getLocale();
        $value = match ($locale) {
            'ar' => $this->name_ar,
            'en' => $this->name_en,
            default => $this->name_ku,
        };

        foreach ([$value, $this->name_en, $this->name_ku, $this->name_ar] as $candidate) {
            if (is_string($candidate) && trim($candidate) !== '') {
                return $candidate;
            }
        }

        return (string) $this->slug;
    }

    public function labels(): array
    {
        return [
            'ku' => $this->name_ku ?: $this->name_en,
            'ar' => $this->name_ar ?: $this->name_en,
            'en' => $this->name_en ?: $this->name_ku,
        ];
    }
}
