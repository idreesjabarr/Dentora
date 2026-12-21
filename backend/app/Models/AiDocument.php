<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiDocument extends Model
{
    protected $fillable = [
        'title', 'description', 'language', 'source_type', 'license_note', 'visibility',
        'status', 'char_count', 'chunk_count', 'content_hash', 'error', 'uploaded_by',
    ];

    public function chunks(): HasMany
    {
        return $this->hasMany(AiDocumentChunk::class, 'document_id')->orderBy('position');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
