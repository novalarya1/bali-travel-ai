<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('document_chunks', function (Blueprint $table) {
            $table->id();
            $table->string('source_type', 50)->index();
            $table->unsignedBigInteger('source_id')->nullable()->index();
            $table->foreignId('destination_id')
                ->nullable()
                ->constrained('destinations')
                ->nullOnDelete();
            $table->string('title');
            $table->string('category')->nullable();
            $table->string('regency')->nullable()->index();
            $table->unsignedInteger('chunk_index')->default(0);
            $table->text('content');
            $table->string('content_hash', 64)->index();
            $table->string('embedding_model', 100)->nullable();
            $table->unsignedInteger('dimensions')->default(0);
            $table->json('embedding')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['source_type', 'source_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_chunks');
    }
};
