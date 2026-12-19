<?php

namespace App\Console\Commands;

use App\Services\Rag\RagService;
use Illuminate\Console\Command;

class RagIndexCommand extends Command
{
    protected $signature = 'rag:index {--force : Buat ulang seluruh embedding meskipun hash konten sama}';

    protected $description = 'Memecah data wisata & sejarah menjadi chunks, membuat vektor embedding, dan menyimpannya ke document_chunks';

    public function handle(RagService $ragService): int
    {
        $force = (bool) $this->option('force');

        $this->info($force
            ? 'Memulai chunking dan re-embedding seluruh korpus (mode --force)...'
            : 'Memulai chunking dan embedding korpus wisata...');

        try {
            $stats = $ragService->indexAll($force, fn (string $message) => $this->line($message));
        } catch (\Throwable $e) {
            $this->error('Proses indexing RAG gagal: ' . $e->getMessage());

            return self::FAILURE;
        }

        $this->table(
            ['Metrik', 'Jumlah'],
            [
                ['Dokumen korpus diproses', $stats['documents']],
                ['Total chunks terbentuk', $stats['chunks_total']],
                ['Chunk baru di-embed', $stats['embedded']],
                ['Chunk dipertahankan (cache hash)', $stats['reused']],
                ['Chunk usang dihapus', $stats['removed']],
            ]
        );

        $this->info('Indexing chunk & embedding selesai.');

        return self::SUCCESS;
    }
}
