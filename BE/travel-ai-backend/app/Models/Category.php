<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
    ];

    /**
     * Relasi 1 Kategori ke Banyak Destinasi (1 to Many)
     */
    public function destinations()
    {
        return $this->hasMany(Destination::class);
    }
}