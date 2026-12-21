<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiDocumentChunk extends Model
{
    protected $fillable = ['document_id', 'position', 'content', 'search_text'];

    // The generated tsvector column is never read by the application.
    protected $hidden = ['search_vector'];

    public function document(): BelongsTo
    {
        return $this->belongsTo(AiDocument::class, 'document_id');
    }
}
