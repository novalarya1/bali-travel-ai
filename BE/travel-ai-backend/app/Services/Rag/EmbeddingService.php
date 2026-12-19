<?php

namespace App\Services\Rag;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Sleep;

class EmbeddingService
{
    /**
     * Menghasilkan vektor embedding untuk satu teks.
     *
     * @return array{model: string, vector: float[]}
     */
    public function embed(string $text, string $taskType = 'RETRIEVAL_DOCUMENT', ?string $preferredProvider = null): array
    {
        $results = $this->embedBatch([$text], $taskType, null, $preferredProvider);

        return $results[0];
    }

    /**
     * Menghasilkan vektor embedding secara batch untuk efisiensi saat indexing.
     * Utama: OpenAI/SumoPod. Cadangan: Gemini.
     *
     * @param  string[]  $texts
     * @param  callable|null  $onStatus
     * @return array<int, array{model: string, vector: float[]}>
     */
    public function embedBatch(
        array $texts,
        string $taskType = 'RETRIEVAL_DOCUMENT',
        ?callable $onStatus = null,
        ?string $preferredProvider = null,
    ): array {
        $texts = array_values(array_map(fn ($t) => trim((string) $t), $texts));

        if ($texts === []) {
            return [];
        }

        $openAiKey = config('rag.openai_embedding_key')
            ?: config('services.openai.key')
            ?: config('services.openai.api_key')
            ?: env('OPENAI_API_KEY');

        $geminiKey = config('services.gemini.key')
            ?: config('services.gemini.api_key')
            ?: env('GEMINI_API_KEY');

        $primary = $preferredProvider ?: (string) config('rag.embedding_provider', 'openai');
        $order = $primary === 'gemini' ? ['gemini', 'openai'] : ['openai', 'gemini'];
        $errors = [];

        foreach ($order as $provider) {
            if ($provider === 'openai' && !empty($openAiKey)) {
                try {
                    return $this->embedWithOpenAI($texts, (string) $openAiKey);
                } catch (\Throwable $e) {
                    $errors['openai'] = $e->getMessage();
                    Log::warning('OpenAI/SumoPod embedding gagal, mencoba cadangan Gemini.', [
                        'message' => $errors['openai'],
                    ]);
                    if ($onStatus) {
                        $onStatus('OpenAI/SumoPod embedding gagal, beralih ke cadangan Gemini...');
                    }
                }
            }

            if ($provider === 'gemini' && !empty($geminiKey)) {
                try {
                    return $this->embedWithGemini($texts, (string) $geminiKey, $taskType, $onStatus);
                } catch (\Throwable $e) {
                    $errors['gemini'] = $e->getMessage();
                    Log::warning('Gemini embedding gagal.', [
                        'message' => $errors['gemini'],
                    ]);
                }
            }
        }

        if ($errors !== []) {
            $summary = collect($errors)
                ->map(fn ($msg, $name) => strtoupper($name) . ": {$msg}")
                ->implode(' | ');

            throw new \RuntimeException($summary);
        }

        throw new \RuntimeException('API Key untuk embedding (OPENAI_API_KEY / GEMINI_API_KEY) belum dikonfigurasi.');
    }

    /**
     * Menghitung kemiripan kosinus (Cosine Similarity) antara dua vektor embedding.
     *
     * @param  float[]  $a
     * @param  float[]  $b
     */
    public function cosineSimilarity(array $a, array $b): float
    {
        $count = count($a);

        if ($count === 0 || $count !== count($b)) {
            return 0.0;
        }

        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;

        for ($i = 0; $i < $count; $i++) {
            $va = (float) $a[$i];
            $vb = (float) $b[$i];
            $dot += $va * $vb;
            $normA += $va * $va;
            $normB += $vb * $vb;
        }

        if ($normA <= 0.0 || $normB <= 0.0) {
            return 0.0;
        }

        return $dot / (sqrt($normA) * sqrt($normB));
    }

    /**
     * @param  string[]  $texts
     * @param  callable|null  $onStatus
     * @return array<int, array{model: string, vector: float[]}>
     */
    private function embedWithGemini(array $texts, string $apiKey, string $taskType, ?callable $onStatus = null): array
    {
        $model = (string) config('rag.embedding_model', 'gemini-embedding-001');
        $modelPath = str_starts_with($model, 'models/') ? $model : "models/{$model}";
        $results = [];

        foreach (array_chunk($texts, 25) as $batch) {
            if (count($batch) === 1) {
                $url = "https://generativelanguage.googleapis.com/v1beta/{$modelPath}:embedContent?key={$apiKey}";
                $response = $this->postGeminiWithRetry($url, [
                    'model' => $modelPath,
                    'content' => ['parts' => [['text' => $batch[0]]]],
                    'taskType' => $taskType,
                ], $onStatus);

                if ($response->failed()) {
                    throw new \RuntimeException(
                        'Gemini embedContent gagal: ' . ($response->json('error.message') ?? $response->status())
                    );
                }

                $values = $response->json('embedding.values');
                if (!is_array($values) || $values === []) {
                    throw new \RuntimeException('Respons Gemini embedding kosong.');
                }

                $results[] = [
                    'model' => $model,
                    'vector' => array_map('floatval', $values),
                ];

                continue;
            }

            $url = "https://generativelanguage.googleapis.com/v1beta/{$modelPath}:batchEmbedContents?key={$apiKey}";
            $requests = array_map(fn ($text) => [
                'model' => $modelPath,
                'content' => ['parts' => [['text' => $text]]],
                'taskType' => $taskType,
            ], $batch);

            $response = $this->postGeminiWithRetry($url, [
                'requests' => $requests,
            ], $onStatus);

            if ($response->failed()) {
                throw new \RuntimeException(
                    'Gemini batchEmbedContents gagal: ' . ($response->json('error.message') ?? $response->status())
                );
            }

            $embeddings = $response->json('embeddings');
            if (!is_array($embeddings) || count($embeddings) !== count($batch)) {
                throw new \RuntimeException('Jumlah vektor Gemini batchEmbedContents tidak sesuai.');
            }

            foreach ($embeddings as $item) {
                $values = $item['values'] ?? null;
                if (!is_array($values) || $values === []) {
                    throw new \RuntimeException('Item vektor Gemini batchEmbedContents kosong.');
                }

                $results[] = [
                    'model' => $model,
                    'vector' => array_map('floatval', $values),
                ];
            }
        }

        return $results;
    }

    private function postGeminiWithRetry(string $url, array $payload, ?callable $onStatus = null)
    {
        $maxAttempts = 5;

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            $response = Http::timeout(90)->acceptJson()->post($url, $payload);

            if ($response->status() !== 429 || $attempt === $maxAttempts) {
                return $response;
            }

            $message = (string) ($response->json('error.message') ?? '');
            $waitSeconds = 60;

            if (preg_match('/retry in (\d+(?:\.\d+)?)s/i', $message, $m)) {
                $waitSeconds = max(5, min(70, (int) ceil((float) $m[1]) + 2));
            }

            if ($onStatus) {
                $onStatus("Batas kuota Gemini Free Tier (100 req/menit) tercapai. Menunggu {$waitSeconds} detik lalu lanjut otomatis...");
            }

            Sleep::sleep($waitSeconds);
        }

        return $response;
    }

    /**
     * @param  string[]  $texts
     * @return array<int, array{model: string, vector: float[]}>
     */
    private function embedWithOpenAI(array $texts, string $apiKey): array
    {
        $endpoint = rtrim((string) config('rag.openai_embedding_url', 'https://ai.sumopod.com/v1/embeddings'), '/');
        if (!str_ends_with($endpoint, '/embeddings')) {
            $endpoint .= '/embeddings';
        }

        $model = (string) config('rag.openai_embedding_model', 'text-embedding-3-small');
        $results = [];

        foreach (array_chunk($texts, 50) as $batch) {
            $response = Http::timeout(90)
                ->acceptJson()
                ->withToken($apiKey)
                ->post($endpoint, [
                    'model' => $model,
                    'input' => $batch,
                ]);

            if ($response->failed()) {
                throw new \RuntimeException(
                    'OpenAI/SumoPod embeddings gagal: ' . ($response->json('error.message') ?? $response->status())
                );
            }

            $data = $response->json('data');
            if (!is_array($data) || count($data) !== count($batch)) {
                throw new \RuntimeException('Jumlah vektor OpenAI/SumoPod tidak sesuai.');
            }

            usort($data, fn ($a, $b) => ($a['index'] ?? 0) <=> ($b['index'] ?? 0));

            foreach ($data as $item) {
                $values = $item['embedding'] ?? null;
                if (!is_array($values) || $values === []) {
                    throw new \RuntimeException('Item vektor OpenAI/SumoPod kosong.');
                }

                $results[] = [
                    'model' => $model,
                    'vector' => array_map('floatval', $values),
                ];
            }
        }

        return $results;
    }
}
