<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminMessage extends Model
{
    protected $fillable = ['user_id', 'sender', 'message', 'read_at'];
}
