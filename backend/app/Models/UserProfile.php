<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserProfile extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id', 'full_name', 'username', 'university', 'academic_year',
        'graduation_year', 'specialisation', 'professional_title', 'bio',
        'qualifications', 'country', 'city', 'contact_email', 'contact_phone',
        'show_contact_email', 'show_contact_phone', 'avatar_path',
        'verification_status', 'verification_note', 'reviewed_by', 'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'academic_year' => 'integer',
            'graduation_year' => 'integer',
            'show_contact_email' => 'boolean',
            'show_contact_phone' => 'boolean',
            'reviewed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
