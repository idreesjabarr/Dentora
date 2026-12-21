<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiUsageLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'feature', 'provider', 'model', 'input_tokens', 'output_tokens', 'status', 'error_code', 'latency_ms'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
