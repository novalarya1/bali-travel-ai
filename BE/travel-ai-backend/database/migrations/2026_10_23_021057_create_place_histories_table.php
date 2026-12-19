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
        Schema::create('place_histories', function (Blueprint $table) {
            $table->id();
            $table->string('place_key', 191);
            $table->string('place_name');
            $table->string('lang', 5)->default('id');
            $table->text('story');
            $table->string('source', 20)->default('ai');
            $table->timestamps();
            $table->unique(['place_key', 'lang']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('place_histories');
    }
};
