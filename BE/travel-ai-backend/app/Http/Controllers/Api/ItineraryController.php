<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Destination;
use App\Models\PlaceHistory;
use App\Services\Rag\RagService;
use Illuminate\Database\QueryException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class ItineraryController extends Controller
{
    private const DEVICE_COOKIE_NAME = 'travel_ai_device';

    // Estimasi per orang (Rp). Ubah sesuai kebutuhan.
    private const MEAL_COSTS = ['hemat' => 100000, 'menengah' => 200000, 'mewah' => 400000]; // per hari
    private const TRANSPORT_COSTS = [
        'jalan kaki' => 0,
        'ojek online' => 30000,   // per perjalanan
        'taksi online' => 60000,  // per perjalanan
        'sewa motor' => 80000,    // per hari
    ];
    private const TRANSPORT_PER_DAY = ['sewa motor'];

    // Kode transport (tetap Indonesia) -> kunci label terjemahan
    private const MODE_KEYS = [
        'jalan kaki' => 'mode_walk',
        'ojek online' => 'mode_ojek',
        'taksi online' => 'mode_taxi',
        'sewa motor' => 'mode_rent',
    ];

    // Jenis aktivitas untuk badge kategori
    private const CATEGORY_TYPES = ['nature', 'culture', 'beach', 'culinary', 'shopping', 'wellness', 'other'];

    private const LABELS_ID = [
        'duration' => 'Durasi',
        'total_cost' => 'Total Biaya',
        'budget' => 'Anggaran',
        'day_unit' => 'Hari',
        'day' => 'Hari',
        'expenses' => 'Perkiraan Total Pengeluaran',
        'tickets' => 'Tiket masuk (tarif utama dari data destinasi)',
        'transport' => 'Transportasi (estimasi)',
        'meals' => 'Makan & minum (estimasi)',
        'total_per_person' => 'Total per orang',
        'expense_note' => 'Belum termasuk penginapan. Harga transport dan makan adalah perkiraan.',
        'not_available' => 'Belum tersedia',
        'free' => 'Gratis',
        'per_person' => 'orang',
        'per_day' => 'hari',
        'hour' => 'jam',
        'no_activities' => 'Belum ada aktivitas untuk hari ini.',
        'no_schedule' => 'Jadwal perjalanan belum tersedia.',
        'rules' => 'Peraturan & Etika Berkunjung',
        'tips' => 'Tips Perjalanan',
        'history' => 'Sejarah Tempat',
        'tickets_short' => 'Tiket',
        'transport_short' => 'Transport',
        'meals_short' => 'Makan',
        'mode_walk' => 'Jalan kaki',
        'mode_ojek' => 'Ojek online',
        'mode_taxi' => 'Taksi online',
        'mode_rent' => 'Sewa motor',
        'budget_hemat' => 'Hemat',
        'budget_menengah' => 'Menengah',
        'budget_mewah' => 'Mewah',
        'cat_nature' => 'Alam',
        'cat_culture' => 'Budaya',
        'cat_beach' => 'Pantai',
        'cat_culinary' => 'Kuliner',
        'cat_shopping' => 'Belanja',
        'cat_wellness' => 'Kesehatan',
        'cat_other' => 'Lainnya',
        'pdf_footer' => 'Harga dan jam operasional perlu diverifikasi sebelum perjalanan.',
        'msg_created' => 'Itinerary "{title}" berhasil dibuat untuk {days} hari.',
        'msg_saved' => 'Itinerary berhasil disimpan ke riwayat.',
        'msg_saved_already' => 'Itinerary ini sudah tersimpan di riwayat.',
        'msg_login' => 'Itinerary berhasil dibuat. Login terlebih dahulu untuk menyimpannya ke riwayat.',
        'msg_loaded' => 'Memuat riwayat: "{title}"',
    ];

    private const LABELS_EN = [
        'duration' => 'Duration',
        'total_cost' => 'Total Cost',
        'budget' => 'Budget',
        'day_unit' => 'Days',
        'day' => 'Day',
        'expenses' => 'Estimated Total Expenses',
        'tickets' => 'Entrance tickets (main rate from destination data)',
        'transport' => 'Transport (estimate)',
        'meals' => 'Food & drinks (estimate)',
        'total_per_person' => 'Total per person',
        'expense_note' => 'Accommodation not included. Transport and food costs are estimates.',
        'not_available' => 'Not available',
        'free' => 'Free',
        'per_person' => 'person',
        'per_day' => 'day',
        'hour' => 'hrs',
        'no_activities' => 'No activities for this day yet.',
        'no_schedule' => 'The travel schedule is not available yet.',
        'rules' => 'Rules & Etiquette',
        'tips' => 'Travel Tips',
        'history' => 'History of the Places',
        'tickets_short' => 'Tickets',
        'transport_short' => 'Transport',
        'meals_short' => 'Food',
        'mode_walk' => 'Walking',
        'mode_ojek' => 'Motorbike taxi',
        'mode_taxi' => 'Car taxi',
        'mode_rent' => 'Motorbike rental',
        'budget_hemat' => 'Budget',
        'budget_menengah' => 'Mid-range',
        'budget_mewah' => 'Luxury',
        'cat_nature' => 'Nature',
        'cat_culture' => 'Culture',
        'cat_beach' => 'Beach',
        'cat_culinary' => 'Culinary',
        'cat_shopping' => 'Shopping',
        'cat_wellness' => 'Wellness',
        'cat_other' => 'Other',
        'pdf_footer' => 'Prices and opening hours should be verified before your trip.',
        'msg_created' => 'Itinerary "{title}" has been created for {days} days.',
        'msg_saved' => 'Itinerary saved to your history.',
        'msg_saved_already' => 'This itinerary is already saved in your history.',
        'msg_login' => 'Itinerary created. Please log in to save it to your history.',
        'msg_loaded' => 'Loading history: "{title}"',
    ];

    // Cadangan jika AI tidak mengirim tips (hanya Bahasa Indonesia)
    private const DEFAULT_TIPS = [
        'Berangkat pagi supaya terhindar dari keramaian dan panas siang hari.',
        'Bawa uang tunai secukupnya untuk tiket, parkir, dan warung kecil.',
        'Siapkan air minum, tabir surya, dan jas hujan tipis karena cuaca Bali bisa berubah cepat.',
        'Pesan transportasi online atau sewa motor lebih awal saat musim liburan.',
        'Simpan salinan tiket dan lokasi penting di ponsel jika sinyal hilang di area pegunungan.',
    ];

    // Aturan umum (hanya Bahasa Indonesia)
    private const DEFAULT_RULES = [
        'Jaga kebersihan, buang sampah pada tempatnya.',
        'Hormati adat dan tradisi setempat, serta ikuti arahan petugas di lokasi.',
        'Jangan menginjak sesajen (canang) yang ada di jalan atau di depan bangunan.',
    ];

    // Aturan per jenis tempat (hanya Bahasa Indonesia)
    private const PLACE_RULES = [
        'pura,tirta empul,tanah lot,uluwatu,besakih,ulun danu,tirta gangga,goa gajah' => [
            'Berpakaian sopan dan menutup bahu serta lutut. Sarung atau selendang biasanya tersedia di pintu masuk.',
            'Wanita yang sedang haid umumnya tidak diperkenankan masuk ke area suci pura.',
            'Dilarang naik ke bangunan suci atau mengganggu umat yang sedang bersembahyang.',
        ],
        'monkey forest,uluwatu,sangeh' => [
            'Jangan memberi makan monyet dan hindari membawa makanan atau barang lepas yang mudah direbut.',
            'Jangan menatap atau menggoda monyet, dan simpan kacamata, topi, serta ponsel dengan aman.',
        ],
        'pantai,beach,melasti,kuta,seminyak,sanur,nusa dua,padang padang' => [
            'Perhatikan bendera dan papan peringatan, jangan berenang di area berarus kuat.',
            'Jangan meninggalkan barang berharga tanpa pengawasan di pantai.',
        ],
        'air terjun,waterfall,tegenungan,tukad cepung,sekumpul' => [
            'Gunakan alas kaki anti-licin dan hati-hati pada batu yang basah.',
            'Ikuti batas area yang ditentukan dan jangan berenang saat debit air besar.',
        ],
        'sawah,rice terrace,tegallalang,jatiluwih,tegalalang' => [
            'Tetap di jalur yang tersedia dan jangan memasuki petak sawah tanpa izin petani.',
            'Jangan memetik atau merusak tanaman padi.',
        ],
        'kebun raya,bedugul,danau,kintamani,batur,gunung' => [
            'Jangan memetik tanaman atau membuang sampah di area kebun dan danau.',
            'Bawa jaket karena udara di dataran tinggi lebih dingin.',
        ],
    ];

    /**
     * Blokir permintaan jika durasi hari bernilai 0 atau minus,
     * baik dari dropdown (days) maupun dari teks chat (mis. "0 hari", "-3 hari").
     */
    private function blockInvalidDuration($rawDays, $text): void
    {
        $message = 'Durasi perjalanan tidak valid atau tidak logis. Jumlah hari minimal 1 hari.';

        // Nilai dari dropdown / parameter days
        if (is_numeric($rawDays) && (float) $rawDays <= 0) {
            throw new \RuntimeException($message, 422);
        }

        // Nilai dari teks chat
        if (is_string($text) && preg_match(
            '/(?<![\d.,])(?<!\d\s)(?:-\s*\d+|(?:minus|negatif|negative)\s*\d+|0+|nol|zero)\s*(?:-\s*)?(?:hari|days?)\b/iu',
            $text
        )) {
            throw new \RuntimeException($message, 422);
        }
    }

    public function generate(Request $request)
    {
        // Default max_execution_time PHP sering terlalu pendek untuk panggilan AI
        @set_time_limit(300);

        try {
            // Batas untuk pengguna yang belum login (di .env: GUEST_ITINERARY_LIMIT, 0 = wajib login)
            $user = $this->currentUser($request);
            $guestLimit = (int) env('GUEST_ITINERARY_LIMIT', 2);
            $windowHours = max(1, (int) env('GUEST_ITINERARY_WINDOW_HOURS', 24));
            $guestDevice = $this->resolveGuestDevice($request);
            $guestKey = $guestDevice['key'];
            $deviceCookie = $guestDevice['cookie'];

            if (!$user && (int) Cache::get($guestKey, 0) >= $guestLimit) {
                $response = response()->json([
                    'success' => false,
                    'login_required' => true,
                    'message' => $guestLimit > 0
                        ? "Batas pembuatan itinerary ({$guestLimit}x dalam {$windowHours} jam per perangkat) sudah tercapai. Silakan login untuk melanjutkan."
                        : 'Silakan login terlebih dahulu untuk menggunakan fitur ini.',
                ], 403);

                return $deviceCookie ? $response->withCookie($deviceCookie) : $response;
            }

            $this->blockInvalidDuration(
                $request->input('days'),
                $request->input('message') ?? $request->input('prompt')
            );

            $validated = $request->validate([
                'days' => 'sometimes|integer|min:1|max:14',
                'message' => 'nullable|string|max:5000',
                'prompt' => 'nullable|string|max:5000',
                'category_ids' => 'sometimes|array',
                'category_ids.*' => 'integer',
                'regency' => 'nullable|string|max:100',
                'budget' => 'nullable|string|max:50',
                'include_rag_contexts' => 'sometimes|boolean',
            ]);

            $pipeline = $this->runItineraryPipeline($validated);

            if (!empty($pipeline['out_of_bali'])) {
                return response()->json([
                    'success' => false,
                    'out_of_bali' => true,
                    'message' => $pipeline['message'],
                ], 200);
            }

            $data = $pipeline['data'];
            $ragResult = $pipeline['rag_result'];
            $cleanJsonText = json_encode($data, JSON_UNESCAPED_UNICODE);

            // Hitung hanya itinerary yang berhasil dibuat oleh tamu
            $guestInfo = null;

            if (!$user) {
                Cache::add($guestKey, 0, now()->addHours($windowHours));
                $used = (int) Cache::increment($guestKey);

                $guestInfo = [
                    'limit' => $guestLimit,
                    'used' => $used,
                    'remaining' => max(0, $guestLimit - $used),
                    'reset_hours' => $windowHours,
                ];
            }

            $payload = [
                'success' => true,
                'reply' => $cleanJsonText,
                'data' => $data,
                'raw_recommendation' => $cleanJsonText,
                'guest' => $guestInfo,
                'rag' => $ragResult['meta'] ?? ['enabled' => false],
                'request' => $request->all(),
            ];

            if (!empty($validated['include_rag_contexts'])) {
                $payload['rag_contexts'] = array_values(array_map(
                    fn ($chunk) => (string) ($chunk['content'] ?? ''),
                    $ragResult['chunks'] ?? []
                ));
            }

            // Penyimpanan ke riwayat dilakukan frontend lewat POST /itinerary-history.
            $response = response()->json($payload, 200);

            return (!$user && $deviceCookie) ? $response->withCookie($deviceCookie) : $response;
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\RuntimeException $e) {
            $code = (int) $e->getCode();
            $status = ($code >= 400 && $code <= 599) ? $code : 500;

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $status);
        } catch (\Throwable $e) {
            Log::error('ItineraryController Error.', [
                'exception' => get_class($e),
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Terjadi kesalahan saat membuat itinerary.',
                // Hanya tampil di lokal saat APP_DEBUG=true
                'debug' => config('app.debug') ? [
                    'exception' => get_class($e),
                    'message' => $e->getMessage(),
                    'file' => basename($e->getFile()),
                    'line' => $e->getLine(),
                ] : null,
            ], 500);
        }
    }

    /**
     * Pipeline inti RAG retrieval + generasi itinerary agar dapat dipakai
     * langsung oleh endpoint HTTP maupun command evaluasi RAGAS.
     *
     * @return array<string, mixed>
     */
    public function runItineraryPipeline(array $validated): array
    {
        @set_time_limit(300);

        $filterDays = (int) ($validated['days'] ?? 3);

        $userPrompt = $validated['message']
            ?? $validated['prompt']
            ?? "Buatkan itinerary {$filterDays} hari di Bali.";

        // Hari yang disebut di chat menang atas dropdown
        $days = $this->extractDaysFromMessage($userPrompt) ?? $filterDays;

        // Anggaran di chat menang atas dropdown
        $budget = $this->extractBudgetFromMessage($userPrompt)
            ?? $this->normalizeBudget($validated['budget'] ?? null);

        $hasFilter = !empty($validated['category_ids']) || !empty($validated['regency']);

        // Retrieval semantik (Chunking + Embedding + Cosine Similarity)
        $ragResult = $this->retrieveRagContext($userPrompt, $validated);
        $ragChunks = $ragResult['chunks'] ?? [];
        $ragDestinationIds = $ragResult['destination_ids'] ?? [];

        if ($ragDestinationIds !== []) {
            $ragOrdered = Destination::query()
                ->with('category')
                ->whereIn('id', $ragDestinationIds)
                ->get(['id', 'category_id', 'name', 'regency', 'ticket_price'])
                ->sortBy(fn ($d) => array_search((int) $d->id, $ragDestinationIds, true))
                ->values();

            $preferred = $hasFilter
                ? $ragOrdered->concat($this->getDestinations($validated))->unique('id')->values()
                : $ragOrdered;
        } else {
            $preferred = $hasFilter ? $this->getDestinations($validated) : collect();
        }

        $others = $this->getOtherDestinations($preferred->pluck('id')->all());

        // Itinerary dibuat per hari (paralel) supaya output tidak terpotong
        $cleanJsonText = $this->generateInParts($userPrompt, $days, $budget, $preferred, $others, $ragChunks);

        // Permintaan di luar Bali: balas pesan penolakan, tanpa itinerary
        $decoded = json_decode($cleanJsonText, true);

        if (is_array($decoded) && !empty($decoded['out_of_bali'])) {
            $lang = $this->normalizeLang($decoded['lang'] ?? 'id');

            $message = is_string($decoded['message'] ?? null) && trim($decoded['message']) !== ''
                ? trim($decoded['message'])
                : 'Tempat ini berada di luar Bali.';

            if ($lang === 'id') {
                $message = 'Tempat ini berada di luar Bali.';
            }

            return [
                'out_of_bali' => true,
                'message' => $message,
                'rag_result' => $ragResult,
            ];
        }

        // Isi biaya, tips, peraturan, sejarah, kategori, dan label bahasa
        $data = $this->attachCosts(
            $this->parseItinerary($cleanJsonText),
            $budget
        );

        return [
            'out_of_bali' => false,
            'data' => $data,
            'rag_result' => $ragResult,
        ];
    }

    /**
     * Pengguna yang login, atau null untuk tamu. Mencoba guard sanctum lalu guard bawaan.
     */
    private function currentUser(Request $request)
    {
        foreach (['sanctum', null] as $guard) {
            try {
                $user = $guard ? $request->user($guard) : $request->user();

                if ($user) {
                    return $user;
                }
            } catch (\Throwable $e) {
                // guard tidak tersedia, coba berikutnya
            }
        }

        return null;
    }

    private function signDeviceId(string $deviceId): string
    {
        return $deviceId . '.' . hash_hmac('sha256', $deviceId, (string) config('app.key'));
    }

    private function verifySignedDeviceCookie(?string $rawCookie): ?string
    {
        if (!is_string($rawCookie) || !str_contains($rawCookie, '.')) {
            return null;
        }

        [$deviceId, $signature] = explode('.', $rawCookie, 2);

        if (!preg_match('/^[a-zA-Z0-9_-]{16,64}$/', $deviceId)) {
            return null;
        }

        $expected = hash_hmac('sha256', $deviceId, (string) config('app.key'));

        return hash_equals($expected, $signature) ? $deviceId : null;
    }

    /**
     * Identifikasi perangkat tamu per browser menggunakan signed HttpOnly cookie
     * atau header X-Device-Id, agar tidak berbagi kuota di balik proxy/NAT.
     */
    private function resolveGuestDevice(Request $request): array
    {
        $cookieDeviceId = $this->verifySignedDeviceCookie(
            $request->cookie(self::DEVICE_COOKIE_NAME)
        );

        if ($cookieDeviceId !== null) {
            return [
                'key' => 'guest_itin:device:' . $cookieDeviceId,
                'cookie' => null,
            ];
        }

        $headerDeviceId = $request->header('X-Device-Id');

        if (is_string($headerDeviceId) && preg_match('/^[a-zA-Z0-9_-]{16,64}$/', $headerDeviceId)) {
            $cookieMinutes = 60 * 24 * 30; // 30 hari; reset kuota tetap mengikuti TTL cache (24 jam)

            return [
                'key' => 'guest_itin:device:' . $headerDeviceId,
                'cookie' => cookie(
                    self::DEVICE_COOKIE_NAME,
                    $this->signDeviceId($headerDeviceId),
                    $cookieMinutes,
                    '/',
                    null,
                    false,
                    true,
                    false,
                    'lax'
                ),
            ];
        }

        $forwardedFor = trim((string) $request->header('X-Forwarded-For', ''));
        $clientIp = $forwardedFor !== ''
            ? trim(explode(',', $forwardedFor)[0])
            : $request->ip();

        return [
            'key' => 'guest_itin:ip:' . $clientIp,
            'cookie' => null,
        ];
    }

    /**
     * Panggil SumoPod. Jika gagal (timeout, 5xx, respons kosong) dan
     * API key Gemini tersedia, coba Gemini sebagai cadangan.
     */
    private function callAI(string $prompt): string
    {
        try {
            return $this->callOpenAI($prompt);
        } catch (\RuntimeException $e) {
            Log::warning('SumoPod gagal, mencoba Gemini.', ['message' => $e->getMessage()]);

            try {
                return $this->callGemini($prompt);
            } catch (\Throwable $fallbackError) {
                Log::warning('Gemini juga gagal.', ['message' => $fallbackError->getMessage()]);

                // Lempar error asli dari SumoPod
                throw $e;
            }
        }
    }

    /**
     * Payload standar untuk SumoPod.
     */
    private function sumopodPayload(string $prompt, int $maxTokens = 8000): array
    {
        $payload = [
            'model' => env('SUMOPOD_MODEL', 'deepseek-v4.1-flash:netra'),
            'messages' => [
                ['role' => 'user', 'content' => $prompt],
            ],
            'response_format' => ['type' => 'json_object'],
            'max_tokens' => $maxTokens,
            'temperature' => 0.7,
        ];

        // Opsional: matikan mode thinking (di .env: SUMOPOD_DISABLE_THINKING=true).
        // Hapus jika API menolak parameter ini (status 400).
        if (filter_var(env('SUMOPOD_DISABLE_THINKING', false), FILTER_VALIDATE_BOOLEAN)) {
            $payload['thinking'] = ['type' => 'disabled'];
        }

        return $payload;
    }

    private function decodeJsonObject(string $text): ?array
    {
        $data = json_decode($this->cleanJson($text), true);

        return is_array($data) ? $data : null;
    }

    private function validDay($day): bool
    {
        return is_array($day)
            && isset($day['activities'])
            && is_array($day['activities'])
            && !empty($day['activities']);
    }

    /**
     * Buat itinerary per hari secara paralel, lalu satu panggilan kecil untuk
     * judul, tips, aturan, sejarah, dan label. Tiap output kecil sehingga
     * tidak terpotong. Return string JSON dengan struktur yang sama seperti
     * sebelumnya (atau JSON out_of_bali).
     */
    private function generateInParts(string $userPrompt, int $days, string $budget, $preferred, $others, array $ragChunks = []): string
    {
        $apiKey = config('services.openai.key')
            ?: config('services.openai.api_key')
            ?: env('OPENAI_API_KEY');

        $allDest = $preferred->concat($others)->values();

        // Bagi daftar destinasi ke tiap hari supaya hari-hari tidak mengulang tempat yang sama
        $prompts = [];

        // Sejarah tersimpan (dari Excel): jadi contoh gaya tulisan dan daftar tempat yang sudah ada
        $historyRows = $this->storedHistoryRows('id');
        $historyExamples = $this->historyExamplesText($historyRows);
        $ragContextText = $this->formatRagContext($ragChunks);

        for ($d = 1; $d <= $days; $d++) {
            $items = $allDest
                ->filter(fn ($item, $idx) => $idx % $days === $d - 1)
                ->values();

            $slice = $items
                ->map(fn ($x) => "- {$x->name} ({$x->regency}): Ticket: {$x->ticket_price}")
                ->implode("\n");

            $known = $items
                ->map(fn ($x) => $this->findHistoryRow($historyRows, $this->historyKey((string) $x->name))?->place_name)
                ->filter()
                ->unique()
                ->values()
                ->implode(', ');

            $prompts[$d] = $this->buildDayPrompt(
                $userPrompt,
                $d,
                $days,
                $budget,
                $slice !== '' ? $slice : '(none)',
                $historyExamples,
                $known,
                $ragContextText
            );
        }

        // Panggilan meta (judul, tips, aturan, label) ikut dikirim bersamaan dengan hari-hari
        $prompts['meta'] = $this->buildMetaPrompt(
            $userPrompt,
            $days,
            $allDest->take(12)->pluck('name')->implode(', ')
        );

        // Semua hari + meta dikirim bersamaan
        $responses = [];
        $poolStarted = microtime(true);

        if (!empty($apiKey)) {
            try {
                $responses = Http::pool(function ($http) use ($prompts, $apiKey) {
                    foreach ($prompts as $d => $p) {
                        $http->as((string) $d)
                            ->timeout(200)
                            ->connectTimeout(15)
                            ->acceptJson()
                            ->withToken($apiKey)
                            ->post('https://ai.sumopod.com/v1/chat/completions', $this->sumopodPayload($p, 5000));
                    }
                });
            } catch (\Throwable $e) {
                Log::warning('Panggilan paralel SumoPod gagal.', ['message' => $e->getMessage()]);
                $responses = [];
            }
        }

        // Catat waktu tiap request paralel untuk mencari bagian yang lambat
        Log::info('Pool SumoPod selesai.', [
            'model' => env('SUMOPOD_MODEL', 'deepseek-v4.1-flash:netra'),
            'thinking_off' => filter_var(env('SUMOPOD_DISABLE_THINKING', false), FILTER_VALIDATE_BOOLEAN),
            'elapsed_s' => round(microtime(true) - $poolStarted, 1),
            'per_request' => collect($responses)->map(
                fn ($r) => $r instanceof \Illuminate\Http\Client\Response
                    ? ['status' => $r->status(), 'time_s' => round((float) ($r->handlerStats()['total_time'] ?? 0), 1)]
                    : 'error'
            )->all(),
        ]);

        $isOutOfBali = fn ($x) => is_array($x) && !empty($x['out_of_bali']);
        $dayObjects = [];
        $history = [];
        $lang = null;

        for ($d = 1; $d <= $days; $d++) {
            $day = null;
            $r = $responses[(string) $d] ?? null;

            if ($r instanceof \Illuminate\Http\Client\Response && $r->successful()) {
                $text = $r->json('choices.0.message.content');
                $day = is_string($text) ? $this->decodeJsonObject($text) : null;

                if (($r->json('choices.0.finish_reason')) === 'length') {
                    Log::warning('Output hari terpotong.', ['day' => $d]);
                }
            }

            if ($isOutOfBali($day)) {
                return json_encode($day, JSON_UNESCAPED_UNICODE);
            }

            // Cadangan: ulangi satu per satu (termasuk fallback Gemini)
            if (!$this->validDay($day)) {
                Log::warning('Hari gagal dari panggilan paralel, mengulang.', ['day' => $d]);
                $day = $this->decodeJsonObject($this->callAI($prompts[$d]));

                if ($isOutOfBali($day)) {
                    return json_encode($day, JSON_UNESCAPED_UNICODE);
                }
            }

            if (!$this->validDay($day)) {
                throw new \RuntimeException('Format itinerary dari AI tidak valid. Silakan coba lagi.', 502);
            }

            $lang ??= is_string($day['lang'] ?? null) ? $day['lang'] : null;
            $day['day'] = $d;
            unset($day['lang']);

            // Sejarah tempat dikumpulkan dari tiap hari
            foreach (($day['history'] ?? []) as $h) {
                if (is_array($h)) {
                    $history[] = $h;
                }
            }
            unset($day['history']);

            $dayObjects[] = $day;
        }

        // Judul, tips, aturan, dan label dari panggilan paralel (tidak fatal jika gagal)
        $meta = [];
        $mr = $responses['meta'] ?? null;

        if ($mr instanceof \Illuminate\Http\Client\Response && $mr->successful()) {
            $mt = $mr->json('choices.0.message.content');
            $meta = is_string($mt) ? ($this->decodeJsonObject($mt) ?? []) : [];
        }

        if (empty($meta)) {
            try {
                $meta = $this->decodeJsonObject($this->callAI($prompts['meta'])) ?? [];
            } catch (\Throwable $e) {
                Log::warning('Panggilan meta (tips/aturan) gagal.', ['message' => $e->getMessage()]);
            }
        }

        // Cadangan: jika tidak ada sejarah dari AI, minta sekali saja untuk tempat yang belum ada di database
        if (empty($history)) {
            try {
                $missing = collect($dayObjects)
                    ->flatMap(fn ($dy) => collect($dy['activities']))
                    ->filter(fn ($a) => is_array($a) && !in_array($a['category_type'] ?? '', ['culinary', 'shopping', 'wellness'], true))
                    ->pluck('place')
                    ->filter()
                    ->unique()
                    ->values();

                // Bahasa Indonesia: tempat yang sudah ada di database tidak perlu diminta lagi
                if (($lang ?? 'id') === 'id') {
                    $missing = $missing
                        ->reject(fn ($p) => $this->findHistoryRow($historyRows, $this->historyKey((string) $p)) !== null)
                        ->values();
                }

                if ($missing->isNotEmpty()) {
                    $h = $this->decodeJsonObject($this->callAI($this->buildHistoryPrompt($userPrompt, $missing->implode(', '))));
                    $history = is_array($h['history'] ?? null) ? $h['history'] : [];
                }
            } catch (\Throwable $e) {
                Log::warning('Panggilan sejarah gagal.', ['message' => $e->getMessage()]);
            }
        }

        $title = is_string($meta['title'] ?? null) && trim($meta['title']) !== ''
            ? trim($meta['title'])
            : "Bali Itinerary {$days}";

        return json_encode([
            'lang' => $lang ?? ($meta['lang'] ?? 'id'),
            'title' => $title,
            'itinerary' => $dayObjects,
            'tips' => $meta['tips'] ?? [],
            'rules' => $meta['rules'] ?? [],
            'history' => $history,
            'labels' => is_array($meta['labels'] ?? null) ? $meta['labels'] : [],
        ], JSON_UNESCAPED_UNICODE);
    }

    private function buildDayPrompt(string $userPrompt, int $day, int $days, string $budget, string $destinations, string $historyExamples = '', string $knownHistory = '', string $ragContext = ''): string
    {
        $historyBlock = '';

        if ($ragContext !== '') {
            $historyBlock .= "\nRETRIEVED SEMANTIC KNOWLEDGE (Top-K chunks via Embedding & Cosine Similarity):\n{$ragContext}\n";
        }

        if ($historyExamples !== '') {
            $historyBlock .= "\nSTORED HISTORY EXAMPLES (written by the site owner; imitate their tone, length, and level of factual detail, but do not copy their facts into other places):\n{$historyExamples}\n";
        }

        if ($knownHistory !== '') {
            $historyBlock .= "\nALREADY STORED HISTORY (Indonesian): {$knownHistory}\nIf you write in Indonesian, do NOT write a history entry for these places because the system already has them. If you write in any other language, write them normally.\n";
        }

        return <<<PROMPT
You are a Smart Travel Assistant for the island of Bali.

USER REQUEST (MAIN COMMAND):
{$userPrompt}

You are planning ONLY day {$day} of a {$days}-day trip. The other days are planned separately, so make this day a complete, self-contained day with its own theme.

LANGUAGE RULE (MOST IMPORTANT):
- Detect the language of the user request above and write ALL text values in that same language.
- JSON keys always stay in English. Place names stay exactly as in the database.
- "transport_mode" and "category_type" are system codes and must NOT be translated.

BALI-ONLY RULE:
- This service only covers the island of Bali.
- If the user request is mainly about a place outside Bali (for example Lombok, Jakarta, Yogyakarta, Singapore, Tokyo), reply ONLY with:
  {"lang": "<ISO 639-1 code of the user's language>", "out_of_bali": true, "message": "<the sentence 'This place is outside Bali.' translated into the user's language>"}
- If the user writes in Indonesian, the message must be exactly: "Tempat ini berada di luar Bali."
- If the request does not name any place, assume Bali.

Budget level of this trip: {$budget} (Hemat = budget/low-cost, Menengah = mid-range, Mewah = luxury). Choose places, restaurants, and activities that fit this level.

Suggested destinations for this day (from the database; the user request still has priority, and other well-known places in Bali are allowed):
{$destinations}
{$historyBlock}
Rules:
- Day number is {$day}. Give it a "title" (day theme, max 4 words).
- 4 to 6 activities, HH:MM time format, ordered from morning to night.
- Write the place name exactly as in the database if the place is listed.
- Do not write ticket prices, the system calculates them.
- "duration_hours" is a number (decimals allowed).
- "description" is one short sentence (max 20 words).
- "transport_mode" must be exactly one of: "Jalan kaki", "Ojek online", "Taksi online", "Sewa motor".
- "tagline" is one short encouraging sentence.
- "tags" contains 3 short keywords.
- "category_type" must be exactly one of: "nature", "culture", "beach", "culinary", "shopping", "wellness", "other". Use "culinary" for restaurants and cafes, "wellness" for spas, "shopping" for shops and markets.
- "lang" is the two-letter ISO 639-1 code of the user's language (for example "id", "en", "es").
- "history": one entry for EVERY tourist place of THIS day (temples, waterfalls, beaches, villages, viewpoints, markets, and other attractions). Skip restaurants, cafes, shops, and rest stops. Each place only once, with 2-3 factual sentences. If unsure about years or names, stay general.
- Reply with valid JSON only, no Markdown or code fence, in this structure:

{
  "lang": "en",
  "day": {$day},
  "title": "Day Theme",
  "activities": [
    {
      "time": "09:00",
      "place": "Place Name",
      "duration_hours": 2,
      "description": "Short description",
      "tagline": "Short sentence",
      "transport_mode": "Sewa motor",
      "tags": ["word1", "word2", "word3"],
      "category_type": "beach"
    }
  ],
  "history": [
    { "place": "Place Name", "story": "Short history of this place." }
  ]
}
PROMPT;
    }

    private function buildMetaPrompt(string $userPrompt, int $days, string $places): string
    {
        $labelsExample = json_encode(self::LABELS_EN, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

        return <<<PROMPT
You are a Smart Travel Assistant for the island of Bali.

USER REQUEST:
{$userPrompt}

A {$days}-day Bali trip is being planned. Example places that may be visited: {$places}

LANGUAGE RULE: Detect the language of the user request and write ALL text values in that language. JSON keys stay in English.

Rules:
- "lang" is the two-letter ISO 639-1 code of the user's language (for example "id", "en", "es").
- "title" is a short name for the whole trip plan.
- "tips": 4 practical travel tips (one sentence each) relevant to the user request and the example places.
- "rules": 4 rules or etiquette (one sentence each) for the places in Bali. Mention the place name if a rule is specific to one place.
- Do not invent official rules, fines, prices, or opening hours.
- "labels": ONLY fill this if the user's language is NOT Indonesian ("id") and NOT English ("en"). Then it has the same keys as the labels example below; translate every value into the user's language, keep the keys, and keep the placeholders {title} and {days} unchanged. If the language is "id" or "en", use an empty object: "labels": {}
- Reply with valid JSON only, no Markdown or code fence, in this structure:

{
  "lang": "en",
  "title": "Trip Plan Name",
  "tips": ["Tip 1", "Tip 2"],
  "rules": ["Rule 1", "Rule 2"],
  "labels": {}
}

Labels example (only needed for languages other than "id" and "en"):
{$labelsExample}
PROMPT;
    }

    private function buildHistoryPrompt(string $userPrompt, string $places): string
    {
        return <<<PROMPT
You are a Smart Travel Assistant for the island of Bali.

USER REQUEST:
{$userPrompt}

LANGUAGE RULE: Detect the language of the user request and write ALL text values in that language. JSON keys stay in English.

Places in the trip: {$places}

Rules:
- "history": one entry for EVERY tourist place in the list above (temples, waterfalls, beaches, villages, viewpoints, markets, and other attractions). Skip restaurants, cafes, shops, and rest stops. Write each place only once, with 2-3 factual sentences. If unsure about years or names, stay general.
- Reply with valid JSON only, no Markdown or code fence, in this structure:

{
  "history": [
    { "place": "Place Name", "story": "Short history of this place." }
  ]
}
PROMPT;
    }

    /**
     * Baca jumlah hari dari pesan chat. Return null jika tidak disebut.
     * Hasil dibatasi 1-14 hari.
     */
    private function extractDaysFromMessage(string $text): ?int
    {
        $words = [
            'satu' => 1, 'dua' => 2, 'tiga' => 3, 'empat' => 4, 'lima' => 5,
            'enam' => 6, 'tujuh' => 7, 'delapan' => 8, 'sembilan' => 9,
            'sepuluh' => 10, 'sebelas' => 11, 'dua belas' => 12,
            'tiga belas' => 13, 'empat belas' => 14,
        ];

        $days = null;

        if (preg_match('/(\d{1,2})\s*(?:-\s*)?(?:hari|day)/i', $text, $m)) {
            $days = (int) $m[1];
        } elseif (preg_match('/(empat belas|tiga belas|dua belas|sebelas|sepuluh|sembilan|delapan|tujuh|enam|lima|empat|tiga|dua|satu)\s+hari/i', $text, $m)) {
            $days = $words[strtolower($m[1])] ?? null;
        } elseif (preg_match('/dua\s+minggu|2\s+minggu|two\s+weeks?|2\s+weeks?/i', $text)) {
            $days = 14;
        } elseif (preg_match('/seminggu|satu\s+minggu|1\s+minggu|one\s+week|a\s+week/i', $text)) {
            $days = 7;
        } elseif (preg_match('/weekend|akhir\s+pekan/i', $text)) {
            $days = 2;
        } elseif (preg_match('/sehari/i', $text)) {
            $days = 1;
        }

        return $days ? max(1, min(14, $days)) : null;
    }

    private function retrieveRagContext(string $userPrompt, array $filters): array
    {
        try {
            $result = app(RagService::class)->retrieve($userPrompt, $filters);

            if (!empty($result['enabled'])) {
                Log::info('RAG retrieval selesai.', $result['meta'] ?? []);
            }

            return $result;
        } catch (\Throwable $e) {
            Log::warning('RAG retrieval gagal, menggunakan fallback SQL.', [
                'message' => $e->getMessage(),
            ]);

            return [
                'enabled' => false,
                'chunks' => [],
                'destination_ids' => [],
                'meta' => ['enabled' => false, 'fallback' => 'sql'],
            ];
        }
    }

    private function formatRagContext(array $ragChunks): string
    {
        if ($ragChunks === []) {
            return '';
        }

        $lines = [];
        foreach (array_slice($ragChunks, 0, 8) as $chunk) {
            $score = $chunk['similarity'] ?? 0;
            $title = $chunk['title'] ?? 'Destinasi';
            $content = trim((string) ($chunk['content'] ?? ''));

            if ($content !== '') {
                $lines[] = "[{$title} | similarity={$score}] {$content}";
            }
        }

        return implode("\n", $lines);
    }

    private function getDestinations(array $validated)
    {
        $columns = ['id', 'category_id', 'name', 'regency', 'ticket_price'];

        $destinations = Destination::query()
            ->with('category')
            ->when(
                !empty($validated['category_ids']),
                fn($q) => $q->whereIn('category_id', $validated['category_ids'])
            )
            ->when(
                !empty($validated['regency']),
                fn($q) => $q->where('regency', $validated['regency'])
            )
            ->limit(30)
            ->get($columns);

        return $destinations->isEmpty()
            ? Destination::query()->limit(15)->get($columns)
            : $destinations;
    }

    private function getOtherDestinations(array $excludeIds)
    {
        return Destination::query()
            ->when(!empty($excludeIds), fn($q) => $q->whereNotIn('id', $excludeIds))
            ->limit(25)
            ->get(['id', 'category_id', 'name', 'regency', 'ticket_price']);
    }

    private function buildPrompt(string $userPrompt, int $days, string $budget, $preferred, $others): string
    {
        $format = fn($list) => $list
            ->map(fn($d) => "- {$d->name} ({$d->regency}): Ticket: {$d->ticket_price}")
            ->implode("\n");

        $preferredContext = $preferred->isNotEmpty()
            ? $format($preferred)
            : '(no filter preference)';

        $othersContext = $others->isNotEmpty()
            ? $format($others)
            : '(none)';

        $labelsExample = json_encode(self::LABELS_EN, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

        return <<<PROMPT
You are a Smart Travel Assistant for the island of Bali.

USER REQUEST (MAIN COMMAND):
{$userPrompt}

LANGUAGE RULE (MOST IMPORTANT):
- Detect the language of the user request above.
- Write ALL text values in that same language: title, day titles, description, tagline, tags, tips, rules, history, and labels.
- Example: if the user writes in English, everything is English. If Spanish, everything is Spanish.
- JSON keys always stay in English. Place names stay exactly as in the database.
- "transport_mode" and "category_type" are system codes: they must stay exactly as the allowed values below and must NOT be translated.

BALI-ONLY RULE:
- This service only covers the island of Bali.
- If the user request is mainly about a place outside Bali (another island, city, or country, for example Lombok, Jakarta, Yogyakarta, Singapore, Tokyo), do NOT create an itinerary.
- In that case reply ONLY with this JSON, nothing else:
  {"lang": "<ISO 639-1 code of the user's language>", "out_of_bali": true, "message": "<the sentence 'This place is outside Bali.' translated into the user's language>"}
- If the user writes in Indonesian, the message must be exactly: "Tempat ini berada di luar Bali."
- If the request does not name any place, assume Bali and create the itinerary as usual.

Priority rules:
1. The user request is the main command and MUST be followed.
2. If the user mentions a location, category, travel style, budget, or specific place, follow it even if it differs from the filter preference.
3. The filter preference is only used when the user does not mention it.
4. The number of days MUST be exactly {$days}. The "itinerary" array must contain exactly {$days} day objects, numbered 1 to {$days}.
5. The budget level of this trip is: {$budget} (Hemat = budget/low-cost, Menengah = mid-range, Mewah = luxury). Choose places, restaurants, and activities that fit this level.

Filter preference destinations:
{$preferredContext}

Other destinations in the database:
{$othersContext}

Rules:
- Every day needs a "title" (day theme, max 4 words) and a list of activities.
- Use HH:MM time format, ordered from morning to night.
- Write the place name exactly as in the database if the place is listed.
- Use database destinations if relevant, but other places in Bali are allowed if the request needs them.
- Do not write ticket prices, the system calculates them.
- "duration_hours" is a number (decimals allowed).
- "transport_mode" must be exactly one of: "Jalan kaki", "Ojek online", "Taksi online", "Sewa motor".
- "tagline" is one short encouraging sentence.
- "tags" contains 3 short keywords.
- "category_type" must be exactly one of: "nature", "culture", "beach", "culinary", "shopping", "wellness", "other". Use "culinary" for restaurants and cafes, "wellness" for spas, "shopping" for shops and markets. This is a system code: do NOT translate it.
- "tips" is REQUIRED at the top level (next to "itinerary"): 5 to 6 practical travel tips (one sentence each) relevant to the places in this itinerary.
- "rules" is REQUIRED at the top level: 5 to 6 rules or etiquette for the places in this itinerary (one sentence each). Mention the place name if a rule is specific to one place.
- Tips and rules must be general and useful. Do not invent official rules, fines, prices, or opening hours.
- "history" has a short history (2-3 sentences) for every tourist place in the itinerary. Skip non-tourist activities such as lunch or rest, and write each place only once. Be factual; if unsure about years or names, stay general.
- "lang" is the two-letter ISO 639-1 code of the user's language (for example "id", "en", "es").
- "labels": ONLY fill this if the user's language is NOT Indonesian ("id") and NOT English ("en"). In that case it has the same keys as the labels example at the end; translate every value into the user's language, keep the keys, and keep the placeholders {title} and {days} unchanged. If the language is "id" or "en", use an empty object: "labels": {}
- Reply with valid JSON only, no Markdown or code fence.
- The JSON must follow this structure:

{
  "lang": "en",
  "title": "Trip Plan Name",
  "itinerary": [
    {
      "day": 1,
      "title": "Day Theme",
      "activities": [
        {
          "time": "09:00",
          "place": "Place Name",
          "duration_hours": 2,
          "description": "Short description",
          "tagline": "Short sentence",
          "transport_mode": "Sewa motor",
          "tags": ["word1", "word2", "word3"],
          "category_type": "beach"
        }
      ]
    }
  ],
  "tips": ["Tip 1", "Tip 2"],
  "rules": ["Rule 1", "Rule 2"],
  "history": [
    { "place": "Place Name", "story": "Short history of this place." }
  ],
  "labels": {}
}

Labels example (only needed for languages other than "id" and "en"):
{$labelsExample}
PROMPT;
    }

    private function callGemini(string $prompt): string
    {
        $apiKey = config('services.gemini.key')
            ?: config('services.gemini.api_key')
            ?: env('GEMINI_API_KEY');

        if (empty($apiKey)) {
            Log::error('Gemini API key belum dikonfigurasi.');
            throw new \RuntimeException('API Key Gemini belum dikonfigurasi.', 500);
        }

        $url = 'https://generativelanguage.googleapis.com/v1beta/'
            . 'models/gemini-2.5-flash:generateContent';

        try {
            $response = Http::timeout(120)
                ->connectTimeout(15)
                ->acceptJson()
                ->post($url . '?key=' . $apiKey, [
                    'contents' => [['parts' => [['text' => $prompt]]]],
                    'generationConfig' => ['responseMimeType' => 'application/json'],
                ]);
        } catch (ConnectionException $e) {
            Log::error('Gemini timeout/koneksi gagal.', ['message' => $e->getMessage()]);
            throw new \RuntimeException('AI terlalu lama merespons. Silakan coba lagi.', 504);
        }

        if ($response->failed()) {
            Log::error('Gemini API request gagal.', [
                'status' => $response->status(),
                'body' => $response->json('error.message') ?? $response->body(),
            ]);
            throw new \RuntimeException('Gemini API gagal memproses permintaan.', 502);
        }

        $result = $response->json();
        $aiText = $result['candidates'][0]['content']['parts'][0]['text'] ?? null;

        if (!is_string($aiText) || trim($aiText) === '') {
            Log::warning('Gemini tidak mengembalikan teks.', [
                'finish_reason' => $result['candidates'][0]['finishReason'] ?? null,
                'response' => $result,
            ]);
            throw new \RuntimeException('AI tidak mengembalikan itinerary.', 502);
        }

        return $aiText;
    }

    private function callOpenAI(string $prompt): string
    {
        $apiKey = config('services.openai.key')
            ?: config('services.openai.api_key')
            ?: env('OPENAI_API_KEY');

        if (empty($apiKey)) {
            Log::error('OpenAI API key belum dikonfigurasi.');
            throw new \RuntimeException('API Key OpenAI belum dikonfigurasi.', 500);
        }

        $payload = $this->sumopodPayload($prompt, 16000);

        $started = microtime(true);

        try {
            $response = Http::timeout(200)
                ->connectTimeout(15)
                ->acceptJson()
                ->withToken($apiKey)
                ->post('https://ai.sumopod.com/v1/chat/completions', $payload);
        } catch (ConnectionException $e) {
            Log::error('OpenAI timeout/koneksi gagal.', [
                'message' => $e->getMessage(),
                'elapsed_s' => round(microtime(true) - $started, 1),
            ]);
            throw new \RuntimeException('AI terlalu lama merespons. Silakan coba lagi.', 504);
        }

        if ($response->failed()) {
            Log::error('OpenAI API request gagal.', [
                'status' => $response->status(),
                'body' => $response->json('error.message') ?? $response->body(),
            ]);
            throw new \RuntimeException('OpenAI API gagal memproses permintaan.', 502);
        }

        $result = $response->json();
        $aiText = $result['choices'][0]['message']['content'] ?? null;

        if (!is_string($aiText) || trim($aiText) === '') {
            Log::warning('OpenAI tidak mengembalikan teks.', [
                'finish_reason' => $result['choices'][0]['finish_reason'] ?? null,
                'response' => $result,
            ]);
            throw new \RuntimeException('AI tidak mengembalikan itinerary.', 502);
        }

        if (($result['choices'][0]['finish_reason'] ?? null) === 'length') {
            Log::warning('Output AI terpotong (finish_reason=length). Naikkan max_tokens.');
        }

        Log::info('SumoPod OK.', ['elapsed_s' => round(microtime(true) - $started, 1)]);

        return $aiText;
    }

    private function cleanJson(string $text): string
    {
        // Buang blok reasoning jika model mengirimkannya
        $text = preg_replace('/<think>.*?<\/think>/s', '', $text);
        $text = preg_replace('/^```(?:json)?\s*/i', '', trim($text));
        $text = preg_replace('/\s*```$/', '', $text);
        $text = trim($text);

        // Ambil dari "{" pertama sampai "}" terakhir
        $start = strpos($text, '{');
        $end = strrpos($text, '}');

        if ($start !== false && $end !== false && $end > $start) {
            $text = substr($text, $start, $end - $start + 1);
        }

        return $text;
    }

    private function parseItinerary(string $json): array
    {
        $data = json_decode($json, true);

        if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
            Log::warning('AI mengembalikan JSON tidak valid.', [
                'json_error' => json_last_error_msg(),
                'response_text' => $json,
            ]);
            throw new \RuntimeException('Format itinerary dari AI tidak valid. Silakan coba lagi.', 502);
        }

        if (!isset($data['title'], $data['itinerary']) || !is_array($data['itinerary'])) {
            Log::warning('Struktur itinerary dari AI tidak sesuai.', [
                'response_data' => $data,
            ]);
            throw new \RuntimeException('Struktur itinerary dari AI tidak sesuai.', 502);
        }

        return $data;
    }

    /**
     * Isi biaya tiap aktivitas, biaya per hari, total, kategori, tips, peraturan,
     * sejarah, dan label bahasa.
     */
    private function attachCosts(array $data, string $budget = 'Menengah'): array
    {
        $lang = $this->normalizeLang($data['lang'] ?? 'id');
        $labels = $this->buildLabels($data['labels'] ?? [], $lang);

        $destinations = Destination::query()
            ->with('category')
            ->get()
            ->map(fn ($d) => [
                'key' => $this->normalizeName($d->name),
                'price' => $this->parsePrice($d->ticket_price),
                'label' => trim((string) $d->ticket_price) ?: null,
                'regency' => $d->regency,
                'type' => $this->typeFromDbCategory($d->category?->name),
            ])
            ->filter(fn ($d) => $d['key'] !== '')
            ->values();

        $mealPerDay = self::MEAL_COSTS[mb_strtolower(trim($budget))] ?? self::MEAL_COSTS['menengah'];
        $startDate = Carbon::today();
        $totals = ['ticket' => 0, 'transport' => 0, 'meal' => 0];

        foreach ($data['itinerary'] as $i => $day) {
            if (!is_array($day)) {
                continue;
            }

            if (!is_array($day['activities'] ?? null)) {
                $day['activities'] = [];
            }

            $dayTicket = 0;
            $dayTransport = 0;
            $rentalPaid = [];

            foreach ($day['activities'] as $j => $activity) {
                // Lewati entri aktivitas yang bukan objek
                if (!is_array($activity)) {
                    unset($day['activities'][$j]);
                    continue;
                }

                $match = $this->findDestination((string) ($activity['place'] ?? ''), $destinations);

                $ticket = $match['price'] ?? $this->priceFromText((string) ($activity['description'] ?? ''));

                $mode = trim((string) ($activity['transport_mode'] ?? ''));
                $modeKey = mb_strtolower($mode);
                $transport = self::TRANSPORT_COSTS[$modeKey] ?? 0;

                // Sewa dihitung sekali per hari
                if (in_array($modeKey, self::TRANSPORT_PER_DAY, true)) {
                    if (isset($rentalPaid[$modeKey])) {
                        $transport = 0;
                    } else {
                        $rentalPaid[$modeKey] = true;
                    }
                }

                // Kategori: dari database jika ada, jika tidak dari tebakan AI
                $type = $match['type'] ?? $this->normalizeType($activity['category_type'] ?? null);

                $activity['cost'] = $ticket ?? 0;
                $activity['ticket_known'] = $ticket !== null;
                $activity['ticket_label'] = $match['label'] ?? null;
                $activity['regency'] = $match['regency'] ?? null;
                $activity['category_key'] = $type;
                $activity['category'] = $labels['cat_' . $type] ?? null;
                $activity['transport_mode'] = $mode ?: null;
                $activity['transport_label'] = $mode
                    ? ($labels[self::MODE_KEYS[$modeKey] ?? ''] ?? $mode)
                    : null;
                $activity['transport_cost'] = $transport;

                $day['activities'][$j] = $activity;

                $dayTicket += $ticket ?? 0;
                $dayTransport += $transport;
            }

            $day['activities'] = array_values($day['activities']);

            try {
                $day['date'] = $startDate->copy()
                    ->addDays((int) $i)
                    ->locale($lang)
                    ->translatedFormat('l, j F Y');
            } catch (\Throwable $e) {
                $day['date'] = $startDate->copy()->addDays((int) $i)->format('Y-m-d');
            }

            $day['ticket_cost'] = $dayTicket;
            $day['transport_cost'] = $dayTransport;
            $day['meal_cost'] = $mealPerDay;
            $day['cost'] = $dayTicket + $dayTransport + $mealPerDay;

            $data['itinerary'][$i] = $day;

            $totals['ticket'] += $dayTicket;
            $totals['transport'] += $dayTransport;
            $totals['meal'] += $mealPerDay;
        }

        // Teks harga tiket dari database diterjemahkan ke bahasa pengguna
        if ($lang !== 'id') {
            $data = $this->translateDbTexts($data, $lang);
        }

        $data['ticket_total'] = $totals['ticket'];
        $data['transport_total'] = $totals['transport'];
        $data['meal_total'] = $totals['meal'];
        $data['total_cost'] = array_sum($totals);
        $data['duration'] = count($data['itinerary']) . ' ' . $labels['day_unit'];
        $data['budget_category'] = $budget;
        $data['budget_label'] = $labels['budget_' . mb_strtolower(trim($budget))] ?? $budget;
        $data['lang'] = $lang;
        $data['labels'] = $labels;

        $data['tips'] = $this->cleanTips($data['tips'] ?? $data['travel_tips'] ?? []);

        // Cadangan bawaan hanya untuk Bahasa Indonesia
        if (empty($data['tips']) && $lang === 'id') {
            $data['tips'] = self::DEFAULT_TIPS;
        }

        $data['rules'] = $this->buildRules($data, $lang);

        // Sejarah: pakai yang sudah tersimpan di database, simpan yang baru dari AI
        $data['history'] = $this->syncHistory(
            $this->cleanHistory($data['history'] ?? []),
            $data['itinerary'],
            $lang
        );

        return $data;
    }

    /**
     * Terjemahkan teks harga tiket dari database ke bahasa pengguna.
     * Hasil di-cache. Jika gagal, teks asli dipertahankan.
     */
    private function translateDbTexts(array $data, string $lang): array
    {
        $unique = [];

        foreach ($data['itinerary'] as $day) {
            if (!is_array($day)) {
                continue;
            }

            foreach (($day['activities'] ?? []) as $activity) {
                foreach (['ticket_label'] as $field) {
                    if (!empty($activity[$field]) && is_string($activity[$field])) {
                        $unique[$activity[$field]] = true;
                    }
                }
            }
        }

        $texts = array_keys($unique);

        if (empty($texts)) {
            return $data;
        }

        $map = [];
        $missing = [];

        foreach ($texts as $text) {
            $cached = Cache::get($this->translationKey($text, $lang));

            if ($cached !== null) {
                $map[$text] = $cached;
            } else {
                $missing[] = $text;
            }
        }

        if (!empty($missing)) {
            try {
                $payload = json_encode(array_values($missing), JSON_UNESCAPED_UNICODE);

                $prompt = <<<PROMPT
Translate every text in the JSON array below into the language with ISO 639-1 code "{$lang}".

Rules:
- Keep every number, currency amount, and the "Rp" symbol exactly as written (for example "Rp 90.000" stays "Rp 90.000").
- Keep line breaks (\\n) and the overall structure of each text.
- Translate only the words (for example "Dewasa" becomes "Adult", "Anak" becomes "Child", "Wisatawan Asing" becomes "Foreign Tourist").
- Return exactly the same number of items, in the same order.
- Reply with valid JSON only, in this format: {"translations": ["...", "..."]}

Texts:
{$payload}
PROMPT;

                $result = json_decode($this->cleanJson($this->callAI($prompt)), true);
                $translated = $result['translations'] ?? null;

                if (is_array($translated) && count($translated) === count($missing)) {
                    foreach ($missing as $i => $original) {
                        $value = is_string($translated[$i] ?? null) ? trim($translated[$i]) : '';

                        if ($value !== '') {
                            $map[$original] = $value;
                            Cache::put($this->translationKey($original, $lang), $value, now()->addDays(30));
                        }
                    }
                }
            } catch (\Throwable $e) {
                Log::warning('Terjemahan teks database gagal.', ['message' => $e->getMessage()]);
            }
        }

        foreach ($data['itinerary'] as $i => $day) {
            if (!is_array($day)) {
                continue;
            }

            foreach (($day['activities'] ?? []) as $j => $activity) {
                foreach (['ticket_label'] as $field) {
                    $original = $activity[$field] ?? null;

                    if (is_string($original) && isset($map[$original])) {
                        $data['itinerary'][$i]['activities'][$j][$field] = $map[$original];
                    }
                }
            }
        }

        return $data;
    }

    private function translationKey(string $text, string $lang): string
    {
        return 'dbtr:' . $lang . ':' . md5($text);
    }

    /**
     * Ubah nama kategori database (Indonesia) menjadi kode jenis.
     */
    private function typeFromDbCategory(?string $name): ?string
    {
        $n = mb_strtolower(trim((string) $name));

        return match (true) {
            str_starts_with($n, 'alam') => 'nature',
            str_starts_with($n, 'budaya') => 'culture',
            str_starts_with($n, 'pantai') => 'beach',
            str_starts_with($n, 'kuliner') => 'culinary',
            default => null,
        };
    }

    private function normalizeType($type): string
    {
        $type = strtolower(trim((string) $type));

        return in_array($type, self::CATEGORY_TYPES, true) ? $type : 'other';
    }

    private function normalizeLang($lang): string
    {
        $lang = strtolower(substr(trim((string) $lang), 0, 2));

        return preg_match('/^[a-z]{2}$/', $lang) ? $lang : 'id';
    }

    /**
     * Label tampilan: terjemahan dari AI, dengan cadangan bawaan (id atau en).
     */
    private function buildLabels($ai, string $lang): array
    {
        $labels = $lang === 'id' ? self::LABELS_ID : self::LABELS_EN;

        if (!is_array($ai)) {
            return $labels;
        }

        foreach ($labels as $key => $default) {
            if (isset($ai[$key]) && is_string($ai[$key]) && trim($ai[$key]) !== '') {
                $labels[$key] = trim($ai[$key]);
            }
        }

        return $labels;
    }

    /**
     * Peraturan dari AI. Untuk Bahasa Indonesia, ditambah aturan otomatis
     * berdasarkan nama tempat dan aturan umum. Maksimal 8.
     */
    private function buildRules(array $data, string $lang = 'id'): array
    {
        $rules = collect($this->cleanTips($data['rules'] ?? $data['peraturan'] ?? []));

        if ($lang !== 'id') {
            return $rules->take(8)->values()->all();
        }

        $places = collect($data['itinerary'])
            ->flatMap(fn ($day) => collect(is_array($day) ? ($day['activities'] ?? []) : [])->pluck('place'))
            ->filter()
            ->map(fn ($p) => mb_strtolower((string) $p))
            ->implode(' | ');

        foreach (self::PLACE_RULES as $keywords => $list) {
            foreach (explode(',', $keywords) as $keyword) {
                if (str_contains($places, trim($keyword))) {
                    $rules = $rules->merge($list);
                    break;
                }
            }
        }

        return $rules
            ->merge(self::DEFAULT_RULES)
            ->unique()
            ->take(8)
            ->values()
            ->all();
    }

    /**
     * Rapikan daftar teks dari AI: hanya teks tidak kosong, tanpa duplikat, maksimal 8.
     */
    private function cleanTips($tips): array
    {
        if (!is_array($tips)) {
            return [];
        }

        return collect($tips)
            ->filter(fn ($t) => is_string($t) && trim($t) !== '')
            ->map(fn ($t) => trim($t))
            ->unique()
            ->take(8)
            ->values()
            ->all();
    }

    /**
     * Rapikan sejarah dari AI: buang entri kosong dan tempat ganda.
     */
    private function cleanHistory($history): array
    {
        if (!is_array($history)) {
            return [];
        }

        return collect($history)
            ->filter(fn ($h) => is_array($h) && !empty($h['place']) && !empty($h['story']))
            ->map(fn ($h) => [
                'place' => trim((string) $h['place']),
                'story' => trim((string) $h['story']),
            ])
            ->unique('place')
            ->values()
            ->all();
    }

    /**
     * Ambil sejarah tersimpan untuk satu bahasa. Kosong jika tabel belum siap.
     */
    private function storedHistoryRows(string $lang)
    {
        try {
            return PlaceHistory::where('lang', $lang)->get();
        } catch (\Throwable $e) {
            Log::warning('Gagal membaca sejarah tersimpan.', ['message' => $e->getMessage()]);

            return collect();
        }
    }

    /**
     * Beberapa sejarah dari Excel sebagai contoh gaya penulisan untuk AI.
     * Sejarah buatan AI tidak dipakai sebagai contoh supaya tidak memperkuat kesalahan sendiri.
     */
    private function historyExamplesText($rows): string
    {
        try {
            return $rows
                ->filter(fn ($r) => ($r->source ?? '') === 'excel' && mb_strlen((string) $r->story) >= 150)
                ->shuffle()
                ->take(3)
                ->map(fn ($r) => '- ' . $r->place_name . ': ' . mb_substr(trim((string) $r->story), 0, 700))
                ->implode("\n");
        } catch (\Throwable $e) {
            return '';
        }
    }

    /**
     * Sejarah untuk itinerary: database dulu, lalu sisanya dari AI.
     * Tempat yang sudah ada di database memakai versi tersimpan. Tempat yang
     * belum ada disimpan dari jawaban AI (source "ai") untuk dipakai berikutnya.
     */
    private function syncHistory(array $aiHistory, array $itinerary, string $lang): array
    {
        try {
            $rows = PlaceHistory::where('lang', $lang)->get();
            $hasRegency = Schema::hasColumn('place_histories', 'regency');

            // Tempat wisata di itinerary, urut sesuai kemunculan
            $places = [];

            foreach ($itinerary as $day) {
                if (!is_array($day)) {
                    continue;
                }

                foreach (($day['activities'] ?? []) as $activity) {
                    if (!is_array($activity)) {
                        continue;
                    }

                    if (in_array($activity['category_key'] ?? '', ['culinary', 'shopping', 'wellness'], true)) {
                        continue;
                    }

                    $name = trim((string) ($activity['place'] ?? ''));
                    $key = $this->historyKey($name);

                    if ($key === '' || isset($places[$key])) {
                        continue;
                    }

                    $places[$key] = ['name' => $name, 'regency' => $activity['regency'] ?? null];
                }
            }

            $aiByKey = [];

            foreach ($aiHistory as $h) {
                $k = $this->historyKey($h['place']);

                if ($k !== '' && !isset($aiByKey[$k])) {
                    $aiByKey[$k] = $h;
                }
            }

            $result = [];
            $seen = [];
            $usedAi = [];

            $add = function ($row, string $name) use (&$result, &$seen) {
                if (isset($seen[$row->id])) {
                    return;
                }

                $seen[$row->id] = true;
                $result[] = ['place' => $name, 'story' => $row->story];
            };

            $store = function (string $key, string $name, string $story, ?string $regency) use ($lang, $hasRegency) {
                $attrs = ['place_name' => $name, 'story' => $story, 'source' => 'ai'];

                if ($hasRegency && $regency) {
                    $attrs['regency'] = $regency;
                }

                try {
                    return PlaceHistory::firstOrCreate(['place_key' => $key, 'lang' => $lang], $attrs);
                } catch (QueryException $e) {
                    // Dua request menyimpan tempat yang sama bersamaan
                    return PlaceHistory::where('place_key', $key)->where('lang', $lang)->first();
                }
            };

            // 1. Tempat di itinerary: database dulu, jika belum ada pakai dari AI lalu simpan
            foreach ($places as $key => $info) {
                $key = (string) $key;
                $row = $this->findHistoryRow($rows, $key);
                $aiKey = $this->matchHistoryKey(array_map('strval', array_keys($aiByKey)), $key);

                if ($aiKey !== null) {
                    $usedAi[$aiKey] = true;
                }

                if (!$row && $aiKey !== null) {
                    $row = $store($key, $info['name'], $aiByKey[$aiKey]['story'], $info['regency'] ?? null);

                    if ($row) {
                        $rows->push($row);
                    }
                }

                if ($row) {
                    $add($row, $info['name']);
                }
            }

            // 2. Sejarah dari AI untuk tempat yang tidak tercocokkan dengan itinerary
            foreach ($aiByKey as $aiKey => $h) {
                if (isset($usedAi[(string) $aiKey])) {
                    continue;
                }

                $row = $this->findHistoryRow($rows, (string) $aiKey);

                if (!$row) {
                    $row = $store((string) $aiKey, $h['place'], $h['story'], null);

                    if ($row) {
                        $rows->push($row);
                    }
                }

                if ($row) {
                    $add($row, $h['place']);
                }
            }

            return $result;
        } catch (\Throwable $e) {
            // Misalnya tabel belum dimigrasi: itinerary tetap jalan dengan sejarah dari AI
            Log::warning('Sinkronisasi sejarah gagal.', ['message' => $e->getMessage()]);

            return $aiHistory;
        }
    }

    private function historyKey(string $name): string
    {
        return mb_substr($this->normalizeName($name), 0, 191);
    }

    /**
     * Cocokkan satu kunci dengan daftar kunci: sama persis, atau saling mengandung.
     * Kunci terpanjang menang.
     */
    private function matchHistoryKey(array $keys, string $key): ?string
    {
        if ($key === '') {
            return null;
        }

        if (in_array($key, $keys, true)) {
            return $key;
        }

        $best = null;

        foreach ($keys as $k) {
            if (mb_strlen($k) < 7 || mb_strlen($key) < 7) {
                continue;
            }

            if (str_contains($key, $k) || str_contains($k, $key)) {
                if ($best === null || mb_strlen($k) > mb_strlen($best)) {
                    $best = $k;
                }
            }
        }

        return $best;
    }

    /**
     * Cari sejarah yang cocok: nama sama persis, atau saling mengandung
     * (misalnya "Pura Tirta Empul" dan "Tirta Empul"). Nama terpanjang menang.
     */
    private function findHistoryRow($rows, string $key)
    {
        if ($key === '') {
            return null;
        }

        $exact = $rows->firstWhere('place_key', $key);

        if ($exact) {
            return $exact;
        }

        $best = null;

        foreach ($rows as $row) {
            $rk = $row->place_key;

            if (mb_strlen($rk) < 7 || mb_strlen($key) < 7) {
                continue;
            }

            if (str_contains($key, $rk) || str_contains($rk, $key)) {
                if ($best === null || mb_strlen($rk) > mb_strlen($best->place_key)) {
                    $best = $row;
                }
            }
        }

        return $best;
    }

    /**
     * Cocokkan nama tempat dari AI dengan destinasi di database.
     * Jika tidak ada yang sama persis, pilih nama yang paling panjang.
     */
    private function findDestination(string $place, $destinations): ?array
    {
        $key = $this->normalizeName($place);

        if ($key === '') {
            return null;
        }

        $exact = $destinations->firstWhere('key', $key);

        if ($exact) {
            return $exact;
        }

        $best = null;

        foreach ($destinations as $d) {
            if (str_contains($key, $d['key']) || str_contains($d['key'], $key)) {
                if ($best === null || mb_strlen($d['key']) > mb_strlen($best['key'])) {
                    $best = $d;
                }
            }
        }

        return $best;
    }

    /**
     * Cadangan: ambil angka "Rp 90.000" dari teks deskripsi.
     */
    private function priceFromText(string $text): ?int
    {
        if (preg_match('/Rp\s?([\d.]+)/i', $text, $m)) {
            return (int) str_replace('.', '', $m[1]);
        }

        return null;
    }

    /**
     * Ambil angka rupiah pertama dari teks harga di database.
     * Contoh: "Rp 25.000/orang. Parkir Motor, Rp 2.000" menjadi 25000.
     */
    private function parsePrice($value): ?int
    {
        if ($value === null) {
            return null;
        }

        if (is_int($value) || is_float($value)) {
            return (int) round($value);
        }

        $text = mb_strtolower(trim((string) $value));

        if ($text === '') {
            return null;
        }

        if (preg_match('/rp\.?\s*(\d[\d.,]*)/', $text, $m)) {
            return (int) preg_replace('/\D/', '', $m[1]);
        }

        if (preg_match('/gratis|free|bebas/', $text)) {
            return 0;
        }

        if (preg_match('/\d[\d.,]*/', $text, $m)) {
            if (preg_match('/^\d+\.\d{1,2}$/', $m[0])) {
                return (int) round((float) $m[0]);
            }

            return (int) preg_replace('/\D/', '', $m[0]);
        }

        return null;
    }

    private function normalizeName(?string $name): string
    {
        $name = mb_strtolower((string) $name);
        $name = preg_replace('/\([^)]*\)/', '', $name);

        return trim(preg_replace('/\s+/', ' ', $name));
    }

    /**
     * Baca tingkat anggaran dari pesan chat. Return null jika tidak disebut.
     */
    private function extractBudgetFromMessage(string $text): ?string
    {
        $t = mb_strtolower($text);

        if (preg_match('/\b(mewah|luxury|luxurious|premium|high[- ]end|bintang\s*5|5[- ]star|sultan)\b/u', $t)) {
            return 'Mewah';
        }

        if (preg_match('/\b(menengah|mid[- ]?range|moderate|medium budget|standar)\b/u', $t)) {
            return 'Menengah';
        }

        if (preg_match('/\b(hemat|murah|irit|ekonomis|terjangkau|backpacker|cheap|affordable|low[- ]cost|low budget|budget[- ]friendly|budget trip|on a budget|tight budget)\b/u', $t)) {
            return 'Hemat';
        }

        return null;
    }

    private function normalizeBudget($value): string
    {
        return match (mb_strtolower(trim((string) $value))) {
            'hemat' => 'Hemat',
            'mewah' => 'Mewah',
            default => 'Menengah',
        };
    }
}
