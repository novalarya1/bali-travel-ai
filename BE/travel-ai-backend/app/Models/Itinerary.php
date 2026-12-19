<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class Itinerary extends Model
{
    use HasFactory;
    protected $table = 'itineraries';
    
    protected $fillable = [
        'user_id',
        'title',
        'budget_category',
        'total_cost',
        'duration',
        'itinerary',
    ];

    protected function casts(): array
    {
        return [
            'itinerary' => 'array',
        ];
    }
}
