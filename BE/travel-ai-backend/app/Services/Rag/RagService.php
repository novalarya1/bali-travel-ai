<?php

namespace App\Services\Rag;

use App\Models\Destination;
use App\Models\DocumentChunk;
use App\Models\PlaceHistory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class RagService
{
    public function __construct(
        private readonly TextChunker $chunker,
        private readonly EmbeddingService $embedder,
    ) {
    }

    /**
     * Mengindeks seluruh korpus (destinations + place_histories):
     * membangun teks dokumen -> chunking -> embedding -> simpan ke document_chunks.
     *
     * @return array{documents: int, chunks_total: int, embedded: int, reused: int, removed: int}
     */
    public function indexAll(bool $force = false, ?callable $onProgress = null): array
    {
        $destinations = Destination::query()->with('category')->get();
        $histories = PlaceHistory::query()->where('lang', 'id')->get();

        $historyByKey = [];
        foreach ($histories as $h) {
            $historyByKey[(string) $h->place_key] = $h;
        }

        $matchedHistoryIds = [];
        $documents = [];

        foreach ($destinations as $dest) {
            $matchedHistory = $this->matchHistoryForDestination($dest->name, $historyByKey);
            if ($matchedHistory) {
                $matchedHistoryIds[$matchedHistory->id] = true;
            }

            $documents[] = [
                'source_type' => 'destination',
                'source_id' => $dest->id,
                'destination_id' => $dest->id,
                'title' => $dest->name,
                'category' => $dest->category?->name,
                'regency' => $dest->regency,
                'text' => $this->chunker->buildDestinationText($dest, $matchedHistory),
                'metadata' => [
                    'category_id' => $dest->category_id,
                    'ticket_price' => $dest->ticket_price,
                    'has_history' => (bool) $matchedHistory,
                ],
            ];
        }

        foreach ($histories as $h) {
            if (isset($matchedHistoryIds[$h->id])) {
                continue;
            }

            $documents[] = [
                'source_type' => 'place_history',
                'source_id' => $h->id,
                'destination_id' => null,
                'title' => $h->place_name,
                'category' => $h->category,
                'regency' => $h->regency,
                'text' => $this->chunker->buildHistoryText($h),
                'metadata' => [
                    'place_key' => $h->place_key,
                    'source' => $h->source,
                ],
            ];
        }

        return $this->syncDocuments($documents, $force, pruneOrphans: true, onProgress: $onProgress);
    }

    /**
     * Sinkronisasi chunk & embedding untuk satu destinasi (dipanggil saat CRUD admin).
     */
    public function syncDestination(Destination $destination): array
    {
        if (!Schema::hasTable('document_chunks')) {
            return ['documents' => 0, 'chunks_total' => 0, 'embedded' => 0, 'reused' => 0, 'removed' => 0];
        }

        $destination->loadMissing('category');
        $histories = PlaceHistory::query()->where('lang', 'id')->get();
        $historyByKey = [];
        foreach ($histories as $h) {
            $historyByKey[(string) $h->place_key] = $h;
        }

        $matchedHistory = $this->matchHistoryForDestination($destination->name, $historyByKey);

        $doc = [
            'source_type' => 'destination',
            'source_id' => $destination->id,
            'destination_id' => $destination->id,
            'title' => $destination->name,
            'category' => $destination->category?->name,
            'regency' => $destination->regency,
            'text' => $this->chunker->buildDestinationText($destination, $matchedHistory),
            'metadata' => [
                'category_id' => $destination->category_id,
                'ticket_price' => $destination->ticket_price,
                'has_history' => (bool) $matchedHistory,
            ],
        ];

        return $this->syncDocuments([$doc], force: false, pruneOrphans: false);
    }

    public function deleteDestinationChunks(int $destinationId): int
    {
        if (!Schema::hasTable('document_chunks')) {
            return 0;
        }

        return DocumentChunk::query()
            ->where('source_type', 'destination')
            ->where('source_id', $destinationId)
            ->delete();
    }

    /**
     * Mengambil Top-K chunk paling relevan menggunakan embedding + Cosine Similarity.
     *
     * @return array{
     *   enabled: bool,
     *   chunks: array<int, array<string, mixed>>,
     *   destination_ids: int[],
     *   meta: array<string, mixed>
     * }
     */
    public function retrieve(string $query, array $filters = [], ?int $topK = null): array
    {
        if (!Schema::hasTable('document_chunks')) {
            return [
                'enabled' => false,
                'chunks' => [],
                'destination_ids' => [],
                'meta' => ['reason' => 'table_missing'],
            ];
        }

        $chunks = DocumentChunk::query()->whereNotNull('embedding')->get();

        if ($chunks->isEmpty()) {
            return [
                'enabled' => false,
                'chunks' => [],
                'destination_ids' => [],
                'meta' => ['reason' => 'empty_index'],
            ];
        }

        $storedModel = (string) ($chunks->first()->embedding_model ?? '');
        $preferredProvider = $storedModel !== ''
            ? (str_contains(strtolower($storedModel), 'gemini') ? 'gemini' : 'openai')
            : null;

        $queryEmbed = $this->embedder->embed($query, 'RETRIEVAL_QUERY', $preferredProvider);
        $queryVector = $queryEmbed['vector'];
        $topK = max(1, $topK ?? (int) config('rag.top_k', 10));
        $minSimilarity = (float) config('rag.min_similarity', 0.2);

        $filterCategoryIds = array_map('intval', $filters['category_ids'] ?? []);
        $filterRegency = isset($filters['regency']) ? mb_strtolower(trim((string) $filters['regency'])) : '';

        $scored = [];

        foreach ($chunks as $chunk) {
            if (!is_array($chunk->embedding) || $chunk->embedding === []) {
                continue;
            }

            // Pastikan dimensi vektor cocok dengan model query saat ini
            if (count($chunk->embedding) !== count($queryVector)) {
                continue;
            }

            $similarity = $this->embedder->cosineSimilarity($queryVector, $chunk->embedding);
            $boost = 0.0;

            $metaCatId = isset($chunk->metadata['category_id']) ? (int) $chunk->metadata['category_id'] : null;
            if ($filterCategoryIds !== [] && $metaCatId !== null && in_array($metaCatId, $filterCategoryIds, true)) {
                $boost += 0.06;
            }

            if ($filterRegency !== '' && $chunk->regency && str_contains(mb_strtolower($chunk->regency), $filterRegency)) {
                $boost += 0.06;
            }

            $finalScore = $similarity + $boost;

            if ($similarity < $minSimilarity && $boost === 0.0) {
                continue;
            }

            $scored[] = [
                'id' => $chunk->id,
                'source_type' => $chunk->source_type,
                'source_id' => $chunk->source_id,
                'destination_id' => $chunk->destination_id,
                'title' => $chunk->title,
                'category' => $chunk->category,
                'regency' => $chunk->regency,
                'chunk_index' => $chunk->chunk_index,
                'content' => $chunk->content,
                'similarity' => round($similarity, 4),
                'score' => round($finalScore, 4),
            ];
        }

        usort($scored, fn ($a, $b) => $b['score'] <=> $a['score']);

        $topChunks = array_slice($scored, 0, $topK);
        $destinationIds = array_values(array_unique(array_filter(array_map(
            fn ($item) => $item['destination_id'] ? (int) $item['destination_id'] : null,
            $topChunks
        ))));

        return [
            'enabled' => true,
            'chunks' => $topChunks,
            'destination_ids' => $destinationIds,
            'meta' => [
                'method' => 'chunk_embedding_cosine',
                'embedding_model' => $queryEmbed['model'],
                'total_chunks_searched' => $chunks->count(),
                'matched_chunks' => count($topChunks),
                'top_similarity' => $topChunks[0]['similarity'] ?? 0.0,
            ],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $documents
     * @return array{documents: int, chunks_total: int, embedded: int, reused: int, removed: int}
     */
    private function syncDocuments(array $documents, bool $force, bool $pruneOrphans, ?callable $onProgress = null): array
    {
        $existingAll = DocumentChunk::query()->get()->groupBy(
            fn ($row) => "{$row->source_type}:{$row->source_id}"
        );

        $pendingPayloads = [];
        $pendingTexts = [];
        $reused = 0;
        $totalChunks = 0;
        $activeSourceKeys = [];

        foreach ($documents as $doc) {
            $sourceKey = "{$doc['source_type']}:{$doc['source_id']}";
            $activeSourceKeys[$sourceKey] = true;

            $existingForSource = ($existingAll->get($sourceKey) ?? collect())
                ->keyBy('chunk_index');

            $chunks = $this->chunker->chunk((string) $doc['text']);
            $totalChunks += count($chunks);

            // Hapus kelebihan chunk_index jika teks dokumen memendek
            $maxIdx = count($chunks) - 1;
            DocumentChunk::query()
                ->where('source_type', $doc['source_type'])
                ->where('source_id', $doc['source_id'])
                ->where('chunk_index', '>', $maxIdx)
                ->delete();

            foreach ($chunks as $chunk) {
                $existing = $existingForSource->get($chunk['chunk_index']);

                if (
                    !$force
                    && $existing
                    && $existing->content_hash === $chunk['content_hash']
                    && is_array($existing->embedding)
                    && $existing->embedding !== []
                ) {
                    $existing->update([
                        'destination_id' => $doc['destination_id'],
                        'title' => $doc['title'],
                        'category' => $doc['category'],
                        'regency' => $doc['regency'],
                        'metadata' => $doc['metadata'],
                    ]);
                    $reused++;
                    continue;
                }

                $pendingPayloads[] = [
                    'source_type' => $doc['source_type'],
                    'source_id' => $doc['source_id'],
                    'destination_id' => $doc['destination_id'],
                    'title' => $doc['title'],
                    'category' => $doc['category'],
                    'regency' => $doc['regency'],
                    'chunk_index' => $chunk['chunk_index'],
                    'content' => $chunk['content'],
                    'content_hash' => $chunk['content_hash'],
                    'metadata' => $doc['metadata'],
                ];
                $pendingTexts[] = $chunk['content'];
            }
        }

        $embedded = 0;
        if ($pendingTexts !== []) {
            $batchPayloadsList = array_chunk($pendingPayloads, 25);
            $batchTextsList = array_chunk($pendingTexts, 25);
            $totalBatches = count($batchTextsList);

            foreach ($batchTextsList as $batchIndex => $batchTexts) {
                $batchPayloads = $batchPayloadsList[$batchIndex];
                $vectors = $this->embedder->embedBatch($batchTexts, 'RETRIEVAL_DOCUMENT', $onProgress);

                DB::transaction(function () use ($batchPayloads, $vectors, &$embedded) {
                    foreach ($batchPayloads as $i => $payload) {
                        $vec = $vectors[$i];
                        DocumentChunk::query()->updateOrCreate(
                            [
                                'source_type' => $payload['source_type'],
                                'source_id' => $payload['source_id'],
                                'chunk_index' => $payload['chunk_index'],
                            ],
                            [
                                'destination_id' => $payload['destination_id'],
                                'title' => $payload['title'],
                                'category' => $payload['category'],
                                'regency' => $payload['regency'],
                                'content' => $payload['content'],
                                'content_hash' => $payload['content_hash'],
                                'embedding_model' => $vec['model'],
                                'dimensions' => count($vec['vector']),
                                'embedding' => $vec['vector'],
                                'metadata' => $payload['metadata'],
                            ]
                        );
                        $embedded++;
                    }
                });

                if ($onProgress) {
                    $num = $batchIndex + 1;
                    $onProgress("Batch {$num}/{$totalBatches} selesai ({$embedded}/" . count($pendingTexts) . " chunk tersimpan).");
                }
            }
        }

        $removed = 0;
        if ($pruneOrphans) {
            foreach ($existingAll as $sourceKey => $rows) {
                if (!isset($activeSourceKeys[$sourceKey])) {
                    $removed += DocumentChunk::query()
                        ->whereIn('id', $rows->pluck('id')->all())
                        ->delete();
                }
            }
        }

        return [
            'documents' => count($documents),
            'chunks_total' => $totalChunks,
            'embedded' => $embedded,
            'reused' => $reused,
            'removed' => $removed,
        ];
    }

    /**
     * @param  array<string, PlaceHistory>  $historyByKey
     */
    private function matchHistoryForDestination(string $name, array $historyByKey): ?PlaceHistory
    {
        $normalized = mb_strtolower($name);
        $normalized = preg_replace('/\([^)]*\)/', '', $normalized);
        $key = mb_substr(trim((string) preg_replace('/\s+/', ' ', $normalized)), 0, 191);

        if ($key === '') {
            return null;
        }

        if (isset($historyByKey[$key])) {
            return $historyByKey[$key];
        }

        $best = null;
        $bestLen = 0;

        foreach ($historyByKey as $hKey => $row) {
            if (mb_strlen($hKey) < 7 || mb_strlen($key) < 7) {
                continue;
            }

            if ((str_contains($key, $hKey) || str_contains($hKey, $key)) && mb_strlen($hKey) > $bestLen) {
                $best = $row;
                $bestLen = mb_strlen($hKey);
            }
        }

        return $best;
    }
}
