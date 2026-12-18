<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CourseCategory extends Model
{
    protected $fillable = ['slug', 'name_ku', 'name_ar', 'name_en', 'position'];

    public function courses(): HasMany
    {
        return $this->hasMany(Course::class, 'category_id');
    }

    public function nameFor(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        $column = 'name_'.(in_array($locale, ['ku', 'ar', 'en'], true) ? $locale : 'en');

        return $this->{$column} ?: $this->name_en;
    }
}
