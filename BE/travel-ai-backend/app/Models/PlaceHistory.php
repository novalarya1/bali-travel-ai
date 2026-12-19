<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlaceHistory extends Model
{

    protected $fillable = [
        'place_key',
        'place_name',
        'regency', 
        'category', 
        'lang', 
        'story', 
        'source'
    ];
}