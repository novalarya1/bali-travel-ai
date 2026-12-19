<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('place_histories', function (Blueprint $table) {
            if (!Schema::hasColumn('place_histories', 'regency')) {
                $table->string('regency')->nullable();
            }

            if (!Schema::hasColumn('place_histories', 'category')) {
                $table->string('category')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('place_histories', function (Blueprint $table) {
            $table->dropColumn(['regency', 'category']);
        });
    }
};