<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocumentChunk extends Model
{
    protected $fillable = [
        'source_type',
        'source_id',
        'destination_id',
        'title',
        'category',
        'regency',
        'chunk_index',
        'content',
        'content_hash',
        'embedding_model',
        'dimensions',
        'embedding',
        'metadata',
    ];

    protected $casts = [
        'chunk_index' => 'integer',
        'dimensions' => 'integer',
        'embedding' => 'array',
        'metadata' => 'array',
    ];

    public function destination(): BelongsTo
    {
        return $this->belongsTo(Destination::class);
    }
}
