<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Destination;
use App\Models\DocumentChunk;
use App\Models\Itinerary;
use App\Models\PlaceHistory;
use App\Models\User;
use App\Services\Rag\EmbeddingService;
use App\Services\Rag\RagService;
use App\Services\Rag\TextChunker;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Tests\TestCase;

class RagChunkingEmbeddingTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $migrations = [
            'database/migrations/2026_09_07_010017_create_categories_table.php',
            'database/migrations/2026_09_07_010017_create_destinations_table.php',
            'database/migrations/2026_09_08_014354_create_users_table.php',
            'database/migrations/2026_09_17_013409_create_cache_table.php',
            'database/migrations/2026_10_13_015527_create_itineraries_table.php',
            'database/migrations/2026_10_23_021057_create_place_histories_table.php',
            'database/migrations/2026_10_26_021844_add_regency_and_category_to_place_histories_table.php',
            'database/migrations/2026_12_19_000001_create_document_chunks_table.php',
        ];

        foreach ($migrations as $path) {
            Artisan::call('migrate', ['--path' => $path, '--force' => true]);
        }
    }

    public function test_text_chunker_splits_long_text_with_overlap(): void
    {
        $chunker = new TextChunker();

        $sentence = 'Pura Tanah Lot terletak di Tabanan Bali dan terkenal dengan pemandangan matahari terbenam di atas batu karang laut. ';
        $longText = str_repeat($sentence, 6);

        $chunks = $chunker->chunk($longText, 180, 40);

        $this->assertGreaterThan(1, count($chunks));
        $this->assertSame(0, $chunks[0]['chunk_index']);
        $this->assertSame(1, $chunks[1]['chunk_index']);
        $this->assertNotEmpty($chunks[0]['content_hash']);
        $this->assertLessThanOrEqual(200, mb_strlen($chunks[0]['content']));
    }

    public function test_cosine_similarity_calculation(): void
    {
        $embedder = new EmbeddingService();

        $this->assertEqualsWithDelta(1.0, $embedder->cosineSimilarity([1.0, 0.0, 0.0], [2.0, 0.0, 0.0]), 0.0001);
        $this->assertEqualsWithDelta(0.0, $embedder->cosineSimilarity([1.0, 0.0], [0.0, 1.0]), 0.0001);
        $this->assertEqualsWithDelta(-1.0, $embedder->cosineSimilarity([1.0, 0.0], [-1.0, 0.0]), 0.0001);
    }

    public function test_rag_index_and_semantic_retrieval(): void
    {
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('services.openai.key', '');
        config()->set('rag.embedding_provider', 'gemini');
        config()->set('rag.chunk_size', 220);
        config()->set('rag.chunk_overlap', 40);
        config()->set('rag.min_similarity', 0.1);

        $beachCat = Category::create(['name' => 'Pantai']);
        $cultureCat = Category::create(['name' => 'Budaya']);

        $kuta = Destination::create([
            'category_id' => $beachCat->id,
            'name' => 'Pantai Kuta',
            'regency' => 'Badung',
            'ticket_price' => 'Gratis',
        ]);

        $besakih = Destination::create([
            'category_id' => $cultureCat->id,
            'name' => 'Pura Besakih',
            'regency' => 'Karangasem',
            'ticket_price' => 'Rp 60.000',
        ]);

        PlaceHistory::create([
            'place_key' => 'pura besakih',
            'place_name' => 'Pura Besakih',
            'regency' => 'Karangasem',
            'category' => 'Budaya',
            'lang' => 'id',
            'story' => str_repeat('Pura Besakih adalah kompleks pura terbesar di lereng Gunung Agung Bali dengan nilai sejarah spiritual Hindu yang sangat tinggi. ', 3),
            'source' => 'excel',
        ]);

        Http::fake([
            'https://generativelanguage.googleapis.com/*batchEmbedContents*' => function ($request) {
                $reqs = $request['requests'] ?? [];
                $embeddings = [];
                foreach ($reqs as $r) {
                    $text = strtolower((string) ($r['content']['parts'][0]['text'] ?? ''));
                    $vec = str_contains($text, 'besakih') || str_contains($text, 'pura')
                        ? [0.05, 0.99, 0.0]
                        : [0.99, 0.05, 0.0];
                    $embeddings[] = ['values' => $vec];
                }

                return Http::response(['embeddings' => $embeddings], 200);
            },
            'https://generativelanguage.googleapis.com/*embedContent*' => function ($request) {
                $text = strtolower((string) ($request['content']['parts'][0]['text'] ?? ''));
                $vec = str_contains($text, 'pura') || str_contains($text, 'sejarah')
                    ? [0.05, 0.99, 0.0]
                    : [0.99, 0.05, 0.0];

                return Http::response(['embedding' => ['values' => $vec]], 200);
            },
        ]);

        $this->artisan('rag:index')->assertSuccessful();

        $this->assertGreaterThanOrEqual(3, DocumentChunk::count());
        $this->assertDatabaseHas('document_chunks', [
            'destination_id' => $besakih->id,
            'source_type' => 'destination',
        ]);
        $this->assertDatabaseHas('document_chunks', [
            'destination_id' => $kuta->id,
            'source_type' => 'destination',
        ]);

        // Re-index tanpa perubahan harus mempertahankan cache hash (embedded = 0)
        $stats = app(RagService::class)->indexAll(false);
        $this->assertSame(0, $stats['embedded']);
        $this->assertGreaterThanOrEqual(3, $stats['reused']);

        // Query bertema pura/sejarah harus menempatkan Pura Besakih di urutan teratas
        $retrieved = app(RagService::class)->retrieve('wisata pura bersejarah di Bali');
        $this->assertTrue($retrieved['enabled']);
        $this->assertSame($besakih->id, $retrieved['destination_ids'][0]);
        $this->assertSame('Pura Besakih', $retrieved['chunks'][0]['title']);
    }

    public function test_generate_itinerary_uses_rag_chunks_when_indexed(): void
    {
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('services.openai.key', 'test-openai-key');
        config()->set('rag.min_similarity', 0.1);

        $cat = Category::create(['name' => 'Alam']);
        $dest = Destination::create([
            'category_id' => $cat->id,
            'name' => 'Air Terjun Tegenungan',
            'regency' => 'Gianyar',
            'ticket_price' => 'Rp 20.000',
        ]);

        DocumentChunk::create([
            'source_type' => 'destination',
            'source_id' => $dest->id,
            'destination_id' => $dest->id,
            'title' => $dest->name,
            'category' => 'Alam',
            'regency' => 'Gianyar',
            'chunk_index' => 0,
            'content' => 'Destinasi Wisata Bali: Air Terjun Tegenungan. Kategori: Alam. Kabupaten/Kota: Gianyar, Bali.',
            'content_hash' => hash('sha256', 'tegenungan'),
            'embedding_model' => 'gemini-embedding-001',
            'dimensions' => 3,
            'embedding' => [0.95, 0.2, 0.0],
            'metadata' => ['category_id' => $cat->id, 'ticket_price' => 'Rp 20.000'],
        ]);

        $capturedPrompts = [];

        Http::fake([
            'https://generativelanguage.googleapis.com/*embedContent*' => Http::response([
                'embedding' => ['values' => [0.95, 0.2, 0.0]],
            ], 200),
            'https://ai.sumopod.com/v1/chat/completions' => function ($request) use (&$capturedPrompts) {
                $prompt = (string) ($request['messages'][0]['content'] ?? '');
                $capturedPrompts[] = $prompt;

                if (str_contains($prompt, 'ONLY day 1')) {
                    return Http::response([
                        'choices' => [[
                            'message' => [
                                'content' => json_encode([
                                    'lang' => 'id',
                                    'day' => 1,
                                    'title' => 'Wisata Alam Gianyar',
                                    'activities' => [[
                                        'time' => '09:00',
                                        'place' => 'Air Terjun Tegenungan',
                                        'duration_hours' => 2,
                                        'description' => 'Menikmati keindahan air terjun di Gianyar.',
                                        'tagline' => 'Segarnya alam Bali.',
                                        'transport_mode' => 'Sewa motor',
                                        'tags' => ['alam', 'air terjun', 'gianyar'],
                                        'category_type' => 'nature',
                                    ]],
                                    'history' => [],
                                ]),
                            ],
                        ]],
                    ], 200);
                }

                return Http::response([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'lang' => 'id',
                                'title' => 'Trip Alam Bali',
                                'tips' => ['Bawa baju ganti.'],
                                'rules' => ['Jaga kebersihan area air terjun.'],
                                'labels' => [],
                            ]),
                        ],
                    ]],
                ], 200);
            },
        ]);

        $res = $this->postJson('/api/generate-itinerary', [
            'days' => 1,
            'message' => 'Buatkan itinerary air terjun di Bali 1 hari',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('rag.method', 'chunk_embedding_cosine')
            ->assertJsonPath('rag.matched_chunks', 1);

        $this->assertTrue(
            collect($capturedPrompts)->contains(fn ($p) => str_contains($p, 'RETRIEVED SEMANTIC KNOWLEDGE') && str_contains($p, 'Air Terjun Tegenungan'))
        );
    }

    public function test_embedding_service_retries_on_gemini_429_rate_limit(): void
    {
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('services.openai.key', '');
        Sleep::fake();

        $attempts = 0;

        Http::fake([
            'https://generativelanguage.googleapis.com/*embedContent*' => function () use (&$attempts) {
                $attempts++;
                if ($attempts === 1) {
                    return Http::response([
                        'error' => [
                            'message' => 'Quota exceeded for metric: embed_content_free_tier_requests. Please retry in 12.4s.',
                        ],
                    ], 429);
                }

                return Http::response([
                    'embedding' => ['values' => [0.5, 0.5, 0.7]],
                ], 200);
            },
        ]);

        $res = app(EmbeddingService::class)->embed('Pantai Sanur di Denpasar');

        $this->assertSame(2, $attempts);
        $this->assertSame([0.5, 0.5, 0.7], $res['vector']);
        Sleep::assertSleptTimes(1);
    }

    public function test_embedding_service_uses_openai_as_primary_and_gemini_as_backup(): void
    {
        config()->set('services.openai.key', 'test-openai-key');
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('rag.embedding_provider', 'openai');

        $shouldFailPrimary = false;

        Http::fake([
            'https://ai.sumopod.com/v1/embeddings' => function () use (&$shouldFailPrimary) {
                if ($shouldFailPrimary) {
                    return Http::response([
                        'error' => ['message' => 'Model invalid'],
                    ], 400);
                }

                return Http::response([
                    'data' => [['index' => 0, 'embedding' => [0.1, 0.2, 0.3]]],
                ], 200);
            },
            'https://generativelanguage.googleapis.com/*embedContent*' => Http::response([
                'embedding' => ['values' => [0.8, 0.6, 0.0]],
            ], 200),
        ]);

        // 1. Jika OpenAI/SumoPod berhasil, pakai OpenAI
        $primaryRes = app(EmbeddingService::class)->embed('Ubud Bali');
        $this->assertSame('text-embedding-3-small', $primaryRes['model']);
        $this->assertSame([0.1, 0.2, 0.3], $primaryRes['vector']);

        // 2. Jika OpenAI/SumoPod gagal, otomatis fallback ke Gemini
        $shouldFailPrimary = true;
        $backupRes = app(EmbeddingService::class)->embed('Ubud Bali');
        $this->assertSame('gemini-embedding-001', $backupRes['model']);
        $this->assertSame([0.8, 0.6, 0.0], $backupRes['vector']);
    }

    public function test_rag_export_eval_command_generates_ragas_dataset(): void
    {
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('services.openai.key', 'test-openai-key');
        config()->set('rag.min_similarity', 0.1);

        $cat = Category::create(['name' => 'Budaya']);
        $dest = Destination::create([
            'category_id' => $cat->id,
            'name' => 'Pura Tanah Lot',
            'regency' => 'Tabanan',
            'ticket_price' => 'Rp 30.000',
        ]);

        DocumentChunk::create([
            'source_type' => 'destination',
            'source_id' => $dest->id,
            'destination_id' => $dest->id,
            'title' => $dest->name,
            'category' => 'Budaya',
            'regency' => 'Tabanan',
            'chunk_index' => 0,
            'content' => 'Destinasi Wisata Bali: Pura Tanah Lot. Kategori: Budaya. Kabupaten/Kota: Tabanan, Bali. Harga Tiket Masuk: Rp 30.000.',
            'content_hash' => hash('sha256', 'tanah-lot'),
            'embedding_model' => 'gemini-embedding-001',
            'dimensions' => 3,
            'embedding' => [0.9, 0.1, 0.0],
            'metadata' => ['category_id' => $cat->id],
        ]);

        Http::fake([
            'https://generativelanguage.googleapis.com/*embedContent*' => Http::response([
                'embedding' => ['values' => [0.9, 0.1, 0.0]],
            ], 200),
            'https://ai.sumopod.com/v1/chat/completions' => function ($request) {
                $prompt = (string) ($request['messages'][0]['content'] ?? '');
                if (str_contains($prompt, 'ONLY day 1')) {
                    return Http::response([
                        'choices' => [[
                            'message' => [
                                'content' => json_encode([
                                    'lang' => 'id',
                                    'day' => 1,
                                    'title' => 'Wisata Budaya Tabanan',
                                    'activities' => [[
                                        'time' => '16:00',
                                        'place' => 'Pura Tanah Lot',
                                        'duration_hours' => 2,
                                        'description' => 'Menikmati pura ikonik di atas karang laut saat sunset.',
                                        'tagline' => 'Pesona senja di Tanah Lot.',
                                        'transport_mode' => 'Sewa motor',
                                        'tags' => ['pura', 'sunset', 'tabanan'],
                                        'category_type' => 'culture',
                                    ]],
                                    'history' => [],
                                ]),
                            ],
                        ]],
                    ], 200);
                }

                return Http::response([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'lang' => 'id',
                                'title' => 'Itinerary Budaya Tabanan',
                                'tips' => ['Datang sebelum matahari terbenam.'],
                                'rules' => ['Gunakan pakaian sopan di area pura.'],
                                'labels' => [],
                            ]),
                        ],
                    ]],
                ], 200);
            },
        ]);

        $inputPath = sys_get_temp_dir() . '/ragas_testset_test.json';
        $outputPath = sys_get_temp_dir() . '/ragas_eval_out_test.json';

        file_put_contents($inputPath, json_encode([[
            'id' => 1,
            'user_input' => 'Buatkan itinerary ke Pura Tanah Lot selama 1 hari.',
            'days' => 1,
            'budget' => 'Menengah',
            'reference' => 'Kunjungi Pura Tanah Lot di Tabanan dengan tiket masuk Rp 30.000.',
        ]]));

        try {
            $this->artisan('rag:export-eval', [
                '--source' => 'testset',
                '--input' => $inputPath,
                '--output' => $outputPath,
            ])->assertSuccessful();

            $this->assertFileExists($outputPath);
            $exported = json_decode((string) file_get_contents($outputPath), true);
            $this->assertCount(1, $exported);
            $this->assertSame('Buatkan itinerary ke Pura Tanah Lot selama 1 hari.', $exported[0]['user_input']);
            $this->assertNotEmpty($exported[0]['retrieved_contexts']);
            $this->assertStringContainsString('Pura Tanah Lot', $exported[0]['retrieved_contexts'][0]);
            $this->assertStringContainsString('Pura Tanah Lot', $exported[0]['response']);
            $this->assertSame('Kunjungi Pura Tanah Lot di Tabanan dengan tiket masuk Rp 30.000.', $exported[0]['reference']);
        } finally {
            @unlink($inputPath);
            @unlink($outputPath);
        }
    }

    public function test_rag_export_eval_command_exports_latest_itineraries_from_database(): void
    {
        config()->set('services.gemini.key', 'test-gemini-key');
        config()->set('services.openai.key', '');
        config()->set('rag.min_similarity', 0.1);

        $user = User::create([
            'name' => 'Noval',
            'email' => 'noval@example.com',
            'password' => bcrypt('password'),
        ]);

        $cat = Category::create(['name' => 'Budaya']);
        $dest = Destination::create([
            'category_id' => $cat->id,
            'name' => 'Pura Besakih',
            'regency' => 'Karangasem',
            'ticket_price' => 'Rp 60.000',
        ]);

        PlaceHistory::create([
            'place_key' => 'pura besakih',
            'place_name' => 'Pura Besakih',
            'regency' => 'Karangasem',
            'category' => 'Budaya',
            'lang' => 'id',
            'story' => 'Pura Besakih adalah kompleks pura terbesar di lereng Gunung Agung Bali.',
            'source' => 'excel',
        ]);

        DocumentChunk::create([
            'source_type' => 'destination',
            'source_id' => $dest->id,
            'destination_id' => $dest->id,
            'title' => $dest->name,
            'category' => 'Budaya',
            'regency' => 'Karangasem',
            'chunk_index' => 0,
            'content' => 'Destinasi Wisata Bali: Pura Besakih. Kategori: Budaya. Kabupaten/Kota: Karangasem, Bali. Harga Tiket Masuk: Rp 60.000.',
            'content_hash' => hash('sha256', 'besakih-db'),
            'embedding_model' => 'gemini-embedding-001',
            'dimensions' => 3,
            'embedding' => [0.95, 0.05, 0.0],
            'metadata' => ['category_id' => $cat->id],
        ]);

        // Buat 12 itinerary di DB untuk memastikan hanya 10 terbaru yang diekspor
        for ($i = 1; $i <= 12; $i++) {
            Itinerary::create([
                'user_id' => $user->id,
                'title' => "Trip Bali #{$i}",
                'budget_category' => 'Menengah',
                'total_cost' => '350000',
                'duration' => '2 Hari',
                'itinerary' => [
                    'title' => "Trip Bali #{$i}",
                    'budget_category' => 'Menengah',
                    'total_cost' => '350000',
                    'duration' => '2 Hari',
                    'itinerary' => [[
                        'day' => 1,
                        'title' => 'Hari Pertama',
                        'activities' => [[
                            'time' => '09:00',
                            'place' => 'Pura Besakih',
                            'cost' => 60000,
                            'description' => 'Mengunjungi pura terbesar di Bali.',
                        ]],
                    ]],
                    'tips' => ['Gunakan kamen saat masuk pura.'],
                    'rules' => ['Patuhi area suci pura.'],
                    'history' => [[
                        'place' => 'Pura Besakih',
                        'story' => 'Kompleks pura bersejarah di Karangasem.',
                    ]],
                ],
            ]);
        }

        Http::fake([
            'https://generativelanguage.googleapis.com/*embedContent*' => Http::response([
                'embedding' => ['values' => [0.95, 0.05, 0.0]],
            ], 200),
        ]);

        $outputPath = sys_get_temp_dir() . '/ragas_db_eval_test.json';

        try {
            $this->artisan('rag:export-eval', [
                '--output' => $outputPath,
            ])->assertSuccessful();

            $this->assertFileExists($outputPath);
            $exported = json_decode((string) file_get_contents($outputPath), true);
            $this->assertCount(10, $exported);
            $this->assertSame(12, $exported[0]['itinerary_id']);
            $this->assertSame(3, $exported[9]['itinerary_id']);
            $this->assertStringContainsString('Trip Bali #12', $exported[0]['user_input']);
            $this->assertStringContainsString('Pura Besakih', $exported[0]['retrieved_contexts'][0]);
            $this->assertStringContainsString('Pura Besakih', $exported[0]['response']);
            $this->assertStringContainsString('Karangasem', $exported[0]['reference']);
        } finally {
            @unlink($outputPath);
        }
    }
}
