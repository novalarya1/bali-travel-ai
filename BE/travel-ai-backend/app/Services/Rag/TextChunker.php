<?php

namespace App\Services\Rag;

use App\Models\Destination;
use App\Models\PlaceHistory;

class TextChunker
{
    /**
     * Memecah teks panjang menjadi beberapa potongan (chunks) dengan overlap
     * agar konteks kalimat tetap terjaga di batas antar chunk.
     *
     * @return array<int, array{chunk_index: int, content: string, content_hash: string}>
     */
    public function chunk(string $text, ?int $chunkSize = null, ?int $overlap = null): array
    {
        $chunkSize = max(100, $chunkSize ?? (int) config('rag.chunk_size', 500));
        $overlap = max(0, min($chunkSize - 20, $overlap ?? (int) config('rag.chunk_overlap', 100)));

        $normalized = trim((string) preg_replace('/\s+/u', ' ', $text));

        if ($normalized === '') {
            return [];
        }

        $totalLength = mb_strlen($normalized, 'UTF-8');

        if ($totalLength <= $chunkSize) {
            return [[
                'chunk_index' => 0,
                'content' => $normalized,
                'content_hash' => hash('sha256', $normalized),
            ]];
        }

        $chunks = [];
        $start = 0;
        $index = 0;

        while ($start < $totalLength) {
            $end = min($totalLength, $start + $chunkSize);

            if ($end < $totalLength) {
                $slice = mb_substr($normalized, $start, $end - $start, 'UTF-8');
                $breakAt = $this->findNaturalBreak($slice);

                if ($breakAt !== null && $breakAt >= (int) floor($chunkSize * 0.5)) {
                    $end = $start + $breakAt;
                }
            }

            $piece = trim(mb_substr($normalized, $start, $end - $start, 'UTF-8'));

            if ($piece !== '') {
                $chunks[] = [
                    'chunk_index' => $index++,
                    'content' => $piece,
                    'content_hash' => hash('sha256', $piece),
                ];
            }

            if ($end >= $totalLength) {
                break;
            }

            $nextStart = $end - $overlap;
            $start = $nextStart > $start ? $nextStart : $end;
        }

        return $chunks;
    }

    public function buildDestinationText(Destination $destination, ?PlaceHistory $history = null): string
    {
        $category = $destination->category?->name ?? 'Wisata Bali';
        $regency = $destination->regency ?: 'Bali';
        $ticket = $destination->ticket_price !== null && trim((string) $destination->ticket_price) !== ''
            ? $destination->ticket_price
            : 'Gratis / Belum tersedia';

        $lines = [
            "Destinasi Wisata Bali: {$destination->name}.",
            "Kategori: {$category}.",
            "Kabupaten/Kota: {$regency}, Bali.",
            "Harga Tiket Masuk: {$ticket}.",
        ];

        if ($history && trim((string) $history->story) !== '') {
            $lines[] = 'Sejarah & Deskripsi Tempat: ' . trim((string) $history->story);
        }

        return implode("\n", $lines);
    }

    public function buildHistoryText(PlaceHistory $history): string
    {
        $lines = [
            "Tempat Wisata Bali: {$history->place_name}.",
        ];

        if (!empty($history->category)) {
            $lines[] = "Kategori: {$history->category}.";
        }

        if (!empty($history->regency)) {
            $lines[] = "Kabupaten/Kota: {$history->regency}, Bali.";
        }

        $lines[] = 'Sejarah & Deskripsi Tempat: ' . trim((string) $history->story);

        return implode("\n", $lines);
    }

    private function findNaturalBreak(string $slice): ?int
    {
        // Prioritaskan akhir kalimat, lalu spasi antar kata
        foreach (['. ', '! ', '? ', '; ', ', '] as $delimiter) {
            $pos = mb_strrpos($slice, $delimiter, 0, 'UTF-8');
            if ($pos !== false) {
                return $pos + mb_strlen($delimiter, 'UTF-8');
            }
        }

        $spacePos = mb_strrpos($slice, ' ', 0, 'UTF-8');

        return $spacePos !== false ? $spacePos : null;
    }
}
