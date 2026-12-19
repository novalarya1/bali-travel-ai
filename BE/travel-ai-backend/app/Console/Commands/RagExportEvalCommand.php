<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\ItineraryController;
use App\Models\Destination;
use App\Models\Itinerary;
use App\Models\PlaceHistory;
use App\Services\Rag\RagService;
use Illuminate\Console\Command;

class RagExportEvalCommand extends Command
{
    protected $signature = 'rag:export-eval
                            {--source=db : Sumber data uji: db (10 itinerary terbaru dari tabel itineraries) atau testset (file JSON)}
                            {--input=../../evaluation/ragas/testset.json : Path file testset JSON (jika --source=testset)}
                            {--output=../../evaluation/ragas/eval_dataset.json : Path output dataset siap evaluasi RAGAS}
                            {--limit=10 : Jumlah itinerary terbaru yang diambil (0 = default 10 untuk db, semua untuk testset)}';

    protected $description = 'Mengekspor dataset evaluasi RAGAS (eval_dataset.json) dari 10 itinerary terbaru di tabel itineraries atau dari file testset';

    public function handle(ItineraryController $controller, RagService $ragService): int
    {
        $source = strtolower(trim((string) $this->option('source')));
        $outputPath = $this->resolvePath((string) $this->option('output'));
        $limit = max(0, (int) $this->option('limit'));

        if ($source === 'db') {
            return $this->exportFromDatabase($ragService, $outputPath, $limit > 0 ? $limit : 10);
        }

        if ($source === 'testset') {
            $inputPath = $this->resolvePath((string) $this->option('input'));

            return $this->exportFromTestset($controller, $inputPath, $outputPath, $limit);
        }

        $this->error("Opsi --source tidak valid: '{$source}'. Gunakan 'db' atau 'testset'.");

        return self::FAILURE;
    }

    private function exportFromDatabase(RagService $ragService, string $outputPath, int $limit): int
    {
        $itineraries = Itinerary::query()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get();

        if ($itineraries->isEmpty()) {
            $this->error('Tabel itineraries masih kosong. Buat dan simpan itinerary terlebih dahulu.');

            return self::FAILURE;
        }

        $destinations = Destination::query()->with('category')->get();
        $histories = PlaceHistory::query()->where('lang', 'id')->get();

        $total = $itineraries->count();
        $this->info("Mengambil {$total} itinerary terbaru dari tabel itineraries dan mencocokkannya dengan RAG chunks...");

        $samples = [];
        $failed = 0;

        foreach ($itineraries as $idx => $row) {
            $num = $idx + 1;
            $payload = is_array($row->itinerary)
                ? $row->itinerary
                : (json_decode((string) $row->itinerary, true) ?? []);

            if (!is_array($payload) || $payload === []) {
                $this->warn("[{$num}/{$total}] Itinerary ID {$row->id} dilewati karena JSON kosong.");
                continue;
            }

            $normalizedPayload = $this->normalizeStoredPayload($row, $payload);
            $places = $this->extractPlaces($normalizedPayload);
            $userInput = $this->buildUserInputFromItinerary($row, $places);

            $this->line("[{$num}/{$total}] Memproses ID {$row->id}: {$row->title}");

            try {
                $ragResult = $ragService->retrieve($userInput);
                $ragMeta = $ragResult['meta'] ?? [];

                if (empty($ragResult['enabled']) && ($ragMeta['reason'] ?? '') === 'empty_index') {
                    $this->error('Tabel document_chunks masih kosong. Jalankan terlebih dahulu: php artisan rag:index');

                    return self::FAILURE;
                }

                $retrievedContexts = array_values(array_filter(array_map(
                    fn ($chunk) => trim((string) ($chunk['content'] ?? '')),
                    $ragResult['chunks'] ?? []
                )));

                $responseText = $this->formatItineraryAsText($normalizedPayload);
                $referenceText = $this->buildReferenceFromCorpus(
                    $row,
                    $normalizedPayload,
                    $places,
                    $destinations,
                    $histories
                );

                $samples[] = [
                    'id' => $row->id,
                    'itinerary_id' => $row->id,
                    'created_at' => optional($row->created_at)->toIso8601String(),
                    'user_input' => $userInput,
                    'retrieved_contexts' => $retrievedContexts,
                    'response' => $responseText,
                    'reference' => $referenceText,
                    'rag_meta' => $ragMeta,
                ];
            } catch (\Throwable $e) {
                $failed++;
                $this->error("[{$num}/{$total}] Gagal memproses itinerary ID {$row->id}: {$e->getMessage()}");
            }
        }

        return $this->writeOutput($samples, $outputPath, $failed);
    }

    private function exportFromTestset(
        ItineraryController $controller,
        string $inputPath,
        string $outputPath,
        int $limit
    ): int {
        if (!is_file($inputPath)) {
            $this->error("File testset tidak ditemukan: {$inputPath}");

            return self::FAILURE;
        }

        $raw = file_get_contents($inputPath);
        $testset = json_decode((string) $raw, true);

        if (!is_array($testset) || $testset === []) {
            $this->error('Isi testset JSON tidak valid atau kosong.');

            return self::FAILURE;
        }

        if ($limit > 0) {
            $testset = array_slice($testset, 0, $limit);
        }

        $total = count($testset);
        $this->info("Menjalankan pipeline RAG untuk {$total} kasus uji dari testset...");

        $samples = [];
        $failed = 0;

        foreach ($testset as $idx => $case) {
            $num = $idx + 1;
            $userInput = trim((string) ($case['user_input'] ?? $case['question'] ?? ''));
            $reference = trim((string) ($case['reference'] ?? $case['ground_truth'] ?? ''));

            if ($userInput === '' || $reference === '') {
                $this->warn("[{$num}/{$total}] Dilewati karena user_input atau reference kosong.");
                continue;
            }

            $this->line("[{$num}/{$total}] Memproses: {$userInput}");

            try {
                $validated = array_filter([
                    'message' => $userInput,
                    'days' => isset($case['days']) ? (int) $case['days'] : 2,
                    'budget' => $case['budget'] ?? 'Menengah',
                    'regency' => $case['regency'] ?? null,
                    'category_ids' => $case['category_ids'] ?? null,
                ], fn ($v) => $v !== null && $v !== '');

                $pipeline = $controller->runItineraryPipeline($validated);
                $ragResult = $pipeline['rag_result'] ?? [];

                $retrievedContexts = array_values(array_filter(array_map(
                    fn ($chunk) => trim((string) ($chunk['content'] ?? '')),
                    $ragResult['chunks'] ?? []
                )));

                $responseText = !empty($pipeline['out_of_bali'])
                    ? (string) ($pipeline['message'] ?? 'Tempat ini berada di luar Bali.')
                    : $this->formatItineraryAsText($pipeline['data'] ?? []);

                $samples[] = [
                    'id' => $case['id'] ?? $num,
                    'user_input' => $userInput,
                    'retrieved_contexts' => $retrievedContexts,
                    'response' => $responseText,
                    'reference' => $reference,
                    'rag_meta' => $ragResult['meta'] ?? [],
                ];
            } catch (\Throwable $e) {
                $failed++;
                $this->error("[{$num}/{$total}] Gagal: {$e->getMessage()}");
            }
        }

        return $this->writeOutput($samples, $outputPath, $failed);
    }

    private function writeOutput(array $samples, string $outputPath, int $failed): int
    {
        if ($samples === []) {
            $this->error('Tidak ada sampel evaluasi yang berhasil dihasilkan.');

            return self::FAILURE;
        }

        $outputDir = dirname($outputPath);
        if (!is_dir($outputDir)) {
            mkdir($outputDir, 0755, true);
        }

        file_put_contents(
            $outputPath,
            json_encode($samples, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
        );

        $this->newLine();
        $this->info("Dataset RAGAS berhasil diekspor ke: {$outputPath}");
        $this->line('Berhasil: ' . count($samples) . " | Gagal: {$failed}");

        return self::SUCCESS;
    }

    private function resolvePath(string $path): string
    {
        if (preg_match('/^(?:[a-zA-Z]:[\\\\\\/]|\\/)/', $path)) {
            return $path;
        }

        return base_path($path);
    }

    private function normalizeStoredPayload(Itinerary $row, array $payload): array
    {
        $days = $payload['itinerary'] ?? $payload['days'] ?? [];

        return [
            'title' => $payload['title'] ?? $row->title ?? 'Rencana Perjalanan',
            'budget_category' => $payload['budget_category'] ?? $payload['budgetCategory'] ?? $row->budget_category ?? '',
            'total_cost' => $payload['total_cost'] ?? $payload['totalCost'] ?? $row->total_cost ?? null,
            'duration' => $payload['duration'] ?? $row->duration ?? '',
            'itinerary' => is_array($days) ? $days : [],
            'history' => is_array($payload['history'] ?? null) ? $payload['history'] : [],
            'tips' => is_array($payload['tips'] ?? null) ? $payload['tips'] : [],
            'rules' => is_array($payload['rules'] ?? null) ? $payload['rules'] : [],
        ];
    }

    /**
     * @return string[]
     */
    private function extractPlaces(array $payload): array
    {
        $places = [];

        foreach (($payload['itinerary'] ?? []) as $day) {
            if (!is_array($day)) {
                continue;
            }

            foreach (($day['activities'] ?? $day['items'] ?? []) as $act) {
                if (!is_array($act)) {
                    continue;
                }

                $name = trim((string) ($act['place'] ?? $act['name'] ?? ''));
                if ($name !== '' && !in_array($name, $places, true)) {
                    $places[] = $name;
                }
            }
        }

        return $places;
    }

    /**
     * @param  string[]  $places
     */
    private function buildUserInputFromItinerary(Itinerary $row, array $places): string
    {
        $title = trim((string) ($row->title ?? 'Wisata Bali'));
        $duration = trim((string) ($row->duration ?? ''));
        $budget = trim((string) ($row->budget_category ?? 'Menengah'));

        $parts = ["Buatkan itinerary wisata Bali bertema \"{$title}\""];
        if ($duration !== '') {
            $parts[] = "selama {$duration}";
        }
        if ($budget !== '') {
            $parts[] = "dengan anggaran {$budget}";
        }
        if ($places !== []) {
            $highlight = implode(', ', array_slice($places, 0, 5));
            $parts[] = "yang mencakup destinasi seperti {$highlight}";
        }

        return implode(' ', $parts) . '.';
    }

    /**
     * Membangun ground-truth reference berbasis data destinasi & sejarah di database
     * untuk destinasi yang muncul di itinerary tersimpan.
     *
     * @param  string[]  $places
     */
    private function buildReferenceFromCorpus(
        Itinerary $row,
        array $payload,
        array $places,
        $destinations,
        $histories
    ): string {
        $facts = [];

        foreach ($places as $placeName) {
            $normPlace = $this->normalizePlaceName($placeName);
            if ($normPlace === '') {
                continue;
            }

            $matchedDest = $destinations->first(function ($d) use ($normPlace) {
                $normDest = $this->normalizePlaceName((string) $d->name);

                return $normDest !== '' && (
                    $normDest === $normPlace
                    || str_contains($normDest, $normPlace)
                    || str_contains($normPlace, $normDest)
                );
            });

            $matchedHistory = $histories->first(function ($h) use ($normPlace) {
                $normHist = $this->normalizePlaceName((string) $h->place_name);

                return $normHist !== '' && (
                    $normHist === $normPlace
                    || str_contains($normHist, $normPlace)
                    || str_contains($normPlace, $normHist)
                );
            });

            if ($matchedDest || $matchedHistory) {
                $label = $matchedDest?->name ?? $matchedHistory?->place_name ?? $placeName;
                $cat = $matchedDest?->category?->name ?? $matchedHistory?->category;
                $reg = $matchedDest?->regency ?? $matchedHistory?->regency;
                $ticket = $matchedDest?->ticket_price;

                $detail = $label;
                $metaParts = array_filter([
                    $cat ? "kategori {$cat}" : null,
                    $reg ? "di {$reg}, Bali" : null,
                    $ticket ? "tiket {$ticket}" : null,
                ]);

                if ($metaParts !== []) {
                    $detail .= ' (' . implode(', ', $metaParts) . ')';
                }

                if ($matchedHistory && trim((string) $matchedHistory->story) !== '') {
                    $detail .= ': ' . trim((string) $matchedHistory->story);
                }

                $facts[] = $detail;
            }
        }

        $header = sprintf(
            'Rencana perjalanan "%s"%s%s di Bali',
            trim((string) ($payload['title'] ?? $row->title ?? 'Wisata Bali')),
            !empty($payload['duration']) ? " berdurasi {$payload['duration']}" : '',
            !empty($payload['budget_category']) ? " dengan kategori anggaran {$payload['budget_category']}" : ''
        );

        if ($facts !== []) {
            return $header . ' mencakup destinasi dari database wisata Bali yaitu: ' . implode('; ', array_slice($facts, 0, 8));
        }

        $placeSummary = $places !== [] ? implode(', ', array_slice($places, 0, 8)) : 'destinasi wisata di Bali';

        return "{$header} yang mengunjungi {$placeSummary}.";
    }

    private function normalizePlaceName(string $name): string
    {
        $clean = mb_strtolower($name);
        $clean = preg_replace('/\([^)]*\)/', '', $clean);

        return trim((string) preg_replace('/\s+/', ' ', $clean));
    }

    private function formatItineraryAsText(array $data): string
    {
        $lines = [];
        $title = trim((string) ($data['title'] ?? 'Rencana Perjalanan'));
        $budget = trim((string) ($data['budget_category'] ?? ''));
        $duration = trim((string) ($data['duration'] ?? ''));
        $totalCost = $data['total_cost'] ?? null;

        $lines[] = "Judul: {$title}";
        if ($duration !== '') {
            $lines[] = "Durasi: {$duration}";
        }
        if ($budget !== '') {
            $lines[] = "Anggaran: {$budget}";
        }
        if (is_numeric($totalCost)) {
            $lines[] = 'Perkiraan Total Biaya: Rp ' . number_format((float) $totalCost, 0, ',', '.');
        } elseif (is_string($totalCost) && trim($totalCost) !== '') {
            $lines[] = 'Perkiraan Total Biaya: ' . trim($totalCost);
        }

        foreach (($data['itinerary'] ?? []) as $day) {
            if (!is_array($day)) {
                continue;
            }

            $dayNum = $day['day'] ?? $day['dayNumber'] ?? '';
            $dayTitle = $day['title'] ?? '';
            $lines[] = "\nHari {$dayNum}: {$dayTitle}";

            foreach (($day['activities'] ?? $day['items'] ?? []) as $act) {
                if (!is_array($act)) {
                    continue;
                }

                $time = $act['time'] ?? '';
                $place = $act['place'] ?? $act['name'] ?? '';
                $desc = $act['description'] ?? $act['note'] ?? '';
                $rawCost = $act['cost'] ?? null;
                $ticket = is_numeric($rawCost)
                    ? ' (Tiket: Rp ' . number_format((float) $rawCost, 0, ',', '.') . ')'
                    : (is_string($rawCost) && trim($rawCost) !== '' ? " (Tiket: {$rawCost})" : '');
                $lines[] = "- {$time} {$place}{$ticket}: {$desc}";
            }
        }

        if (!empty($data['history']) && is_array($data['history'])) {
            $lines[] = "\nSejarah Tempat:";
            foreach ($data['history'] as $h) {
                $place = $h['place'] ?? '';
                $story = $h['story'] ?? '';
                if ($place !== '' && $story !== '') {
                    $lines[] = "- {$place}: {$story}";
                }
            }
        }

        if (!empty($data['tips']) && is_array($data['tips'])) {
            $lines[] = "\nTips: " . implode(' ', $data['tips']);
        }

        if (!empty($data['rules']) && is_array($data['rules'])) {
            $lines[] = 'Aturan: ' . implode(' ', $data['rules']);
        }

        return trim(implode("\n", $lines));
    }
}
