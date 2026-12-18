<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ClinicalCategory extends Model
{
    protected $fillable = [
        'slug', 'name_ku', 'name_ar', 'name_en', 'description_ku', 'description_ar', 'description_en',
        'position', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'position' => 'integer',
        ];
    }

    public function cases(): HasMany
    {
        return $this->hasMany(ClinicalCase::class, 'category_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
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
