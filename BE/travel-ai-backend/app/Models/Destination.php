<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Destination extends Model
{
    use HasFactory;

    protected $fillable = [
        'category_id',
        'name',
        'regency',
        'ticket_price',
    ];

    public function category()
    {
        return $this->belongsTo(Category::class);
    }
}