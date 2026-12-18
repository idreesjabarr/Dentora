<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class ClinicalSpecialty extends Model
{
    protected $fillable = [
        'slug', 'name_ku', 'name_ar', 'name_en', 'description_ku', 'description_ar', 'description_en',
        'required_sections', 'position', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'required_sections' => 'array',
            'is_active' => 'boolean',
            'position' => 'integer',
        ];
    }

    public function cases(): HasMany
    {
        return $this->hasMany(ClinicalCase::class, 'specialty_id');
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

    public function descriptions(): array
    {
        return [
            'ku' => $this->description_ku ?: $this->description_en,
            'ar' => $this->description_ar ?: $this->description_en,
            'en' => $this->description_en ?: $this->description_ku,
        ];
    }

    public static function uniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: 'specialty';
        $slug = $base;
        $i = 2;

        while (static::where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
