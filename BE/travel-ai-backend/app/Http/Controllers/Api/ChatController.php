<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Itinerary;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ChatController extends Controller
{
    public function sendMessage(Request $request)
    {
        $userMessage = $request->input('message')
            ?? $request->input('prompt');

        if (!is_string($userMessage) || trim($userMessage) === '') {
            return response()->json([
                'success' => false,
                'message' => 'Pesan tidak boleh kosong.',
            ], 422);
        }

        $apiKey = config('services.gemini.key')
            ?? env('GEMINI_API_KEY');

        if (!$apiKey) {
            Log::error('GEMINI_API_KEY tidak ditemukan.');

            return response()->json([
                'success' => false,
                'message' => 'API Key belum dikonfigurasi di server.',
            ], 500);
        }

        try {
            $instruction = <<<PROMPT
Kamu adalah AI travel assistant untuk perjalanan wisata di Bali.

Jawab pesan pengguna dalam bahasa yang sesuai dengan pesan pengguna.

Kamu WAJIB mengembalikan JSON valid saja, tanpa markdown
atau teks di luar JSON, dengan struktur:

{
  "reply": "Jawaban yang akan ditampilkan kepada pengguna",
  "itinerary": null
}

Jika pengguna meminta dibuatkan itinerary perjalanan,
isi itinerary dengan objek berikut:

{
  "title": "Judul perjalanan",
  "budgetCategory": "Budget",
  "totalCost": "Rp500.000",
  "duration": "2 hari",
  "localTips": [
    "Tips perjalanan"
  ],
  "days": [
    {
      "dayNumber": 1,
      "title": "Hari pertama",
      "date": "",
      "items": [
        {
          "time": "09:00",
          "name": "Nama destinasi",
          "cost": "Rp50.000",
          "note": "Deskripsi kegiatan",
          "location": "Lokasi destinasi",
          "tag": "Wisata",
          "rule": ""
        }
      ]
    }
  ]
}

Ketentuan:
- itinerary harus null jika pengguna hanya bertanya,
  mengobrol, atau belum meminta itinerary.
- Jangan mengarang kepastian harga. Jika belum diketahui,
  gunakan "Belum diketahui".
- Sesuaikan jumlah hari dengan permintaan pengguna.
- reply harus berupa teks biasa yang ramah dan ringkas,
  bukan objek JSON tambahan.
- itinerary harus berupa objek JSON, bukan string.
PROMPT;

            $response = Http::timeout(45)
                ->post(
                    'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key='
                        . $apiKey,
                    [
                        'contents' => [
                            [
                                'parts' => [
                                    [
                                        'text' => $instruction
                                            . "\n\nPesan pengguna:\n"
                                            . $userMessage,
                                    ],
                                ],
                            ],
                        ],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                        ],
                    ]
                );

            if (!$response->successful()) {
                Log::error('Gemini API error', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'Gagal menghubungi AI Service.',
                ], 500);
            }

            $replyText = $response->json(
                'candidates.0.content.parts.0.text'
            );

            if (!is_string($replyText) || trim($replyText) === '') {
                return response()->json([
                    'success' => false,
                    'message' => 'AI tidak memberikan respons.',
                ], 500);
            }

            $aiData = json_decode($replyText, true);

            if (
                !is_array($aiData)
                || !isset($aiData['reply'])
                || !is_string($aiData['reply'])
            ) {
                Log::warning('Format JSON Gemini tidak valid.', [
                    'response' => $replyText,
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'Format respons AI tidak valid. Silakan coba lagi.',
                ], 502);
            }

            $itinerary = $aiData['itinerary'] ?? null;
            $savedItinerary = null;

            // Simpan hanya jika respons benar-benar berisi itinerary.
            if (
                is_array($itinerary)
                && isset($itinerary['title'])
                && is_string($itinerary['title'])
                && isset($itinerary['days'])
                && is_array($itinerary['days'])
            ) {
                $savedItinerary = Itinerary::create([
                    'user_id' => $request->user()->id,
                    'title' => $itinerary['title'],
                    'budget_category' =>
                        $itinerary['budgetCategory'] ?? null,
                    'total_cost' => isset($itinerary['totalCost'])
                        ? (string) $itinerary['totalCost']
                        : null,
                    'duration' => isset($itinerary['duration'])
                        ? (string) $itinerary['duration']
                        : null,
                    'itinerary' => $itinerary,
                ]);
            }

            return response()->json([
                'success' => true,
                'reply' => $aiData['reply'],
                'text' => $aiData['reply'],
                'itinerary' => $itinerary,
                'saved' => $savedItinerary !== null,
                'itinerary_id' => $savedItinerary?->id,
            ]);

        } catch (\Throwable $e) {
            Log::error('ChatController error', [
                'message' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Terjadi kesalahan saat memproses pesan.',
            ], 500);
        }
    }
}