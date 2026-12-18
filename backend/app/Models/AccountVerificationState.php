<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccountVerificationState extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id', 'email_status', 'email_verified_at', 'professional_status',
        'professional_verified_at', 'reviewed_by', 'review_note',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'professional_verified_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
