<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('place_histories', function (Blueprint $table) {
            $table->string('regency')->nullable()->after('place_name');
            $table->string('category')->nullable()->after('regency');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('place_histories', function (Blueprint $table) {
            $table->dropColumn(['regency', 'category']);
        });
    }
};
