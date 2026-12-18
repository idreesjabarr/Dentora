<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CourseLesson extends Model
{
    public const TYPES = ['text', 'image', 'video', 'resource'];

    protected $fillable = [
        'course_id', 'section_id', 'title', 'content_type', 'body', 'image_path',
        'video_url', 'resource_path', 'resource_name', 'duration_minutes', 'position',
    ];

    protected function casts(): array
    {
        return ['duration_minutes' => 'integer'];
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(CourseSection::class, 'section_id');
    }

    public function progress(): HasMany
    {
        return $this->hasMany(LessonProgress::class, 'lesson_id');
    }
}
