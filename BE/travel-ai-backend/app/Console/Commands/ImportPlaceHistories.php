<?php

namespace App\Console\Commands;

use App\Models\PlaceHistory;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\IOFactory;

class ImportPlaceHistories extends Command
{
    protected $signature = 'history:import
                            {file=database/data/sejarah_wisata.xlsx : Path XLSX atau CSV dari root project}
                            {--sheet=Data Sejarah : Nama sheet (khusus XLSX)}
                            {--lang=id : Kode bahasa isi sejarah}
                            {--update : Timpa sejarah yang sudah ada}';

    protected $description = 'Impor sejarah tempat wisata dari XLSX/CSV ke tabel place_histories';

    // Nama kolom yang dikenali (huruf kecil) -> kolom tujuan
    private const COLUMNS = [
        'place_name' => ['nama tempat wisata', 'nama tempat', 'place_name', 'place'],
        'regency' => ['kabupaten/kota', 'kabupaten', 'regency'],
        'category' => ['kategori', 'category'],
        'story' => ['sejarah tempat', 'sejarah', 'story'],
    ];

    public function handle(): int
    {
        $path = base_path($this->argument('file'));
        $lang = strtolower((string) $this->option('lang'));

        if (!is_file($path)) {
            $this->error("File tidak ditemukan: {$path}");

            return self::FAILURE;
        }

        try {
            $rows = $this->readRows($path);
        } catch (\Throwable $e) {
            $this->error('Gagal membaca file: ' . $e->getMessage());

            return self::FAILURE;
        }

        if (count($rows) < 2) {
            $this->error('File kosong atau hanya berisi header.');

            return self::FAILURE;
        }

        // Petakan nama kolom di header ke indeks kolom
        $header = array_map(fn ($h) => mb_strtolower(trim((string) $h)), array_shift($rows));
        $index = [];

        foreach (self::COLUMNS as $target => $aliases) {
            foreach ($aliases as $alias) {
                $pos = array_search($alias, $header, true);

                if ($pos !== false) {
                    $index[$target] = $pos;
                    break;
                }
            }
        }

        foreach (['place_name', 'story'] as $required) {
            if (!isset($index[$required])) {
                $this->error("Kolom wajib tidak ditemukan untuk '{$required}'. Header terbaca: " . implode(', ', $header));

                return self::FAILURE;
            }
        }

        $cell = fn (array $row, string $col) => isset($index[$col])
            ? trim((string) ($row[$index[$col]] ?? ''))
            : '';

        $created = $updated = $skipped = 0;

        DB::transaction(function () use ($rows, $cell, $lang, &$created, &$updated, &$skipped) {
            foreach ($rows as $row) {
                $name = $cell($row, 'place_name');
                $story = $cell($row, 'story');

                if ($name === '' || $story === '') {
                    $skipped++;
                    continue;
                }

                // Sama dengan normalizeName() di ItineraryController
                $key = mb_strtolower($name);
                $key = preg_replace('/\([^)]*\)/', '', $key);
                $key = mb_substr(trim(preg_replace('/\s+/', ' ', $key)), 0, 191);

                $values = [
                    'place_name' => $name,
                    'regency' => $cell($row, 'regency') ?: null,
                    'category' => $cell($row, 'category') ?: null,
                    'story' => preg_replace('/\s+/', ' ', $story),
                    'source' => 'excel',
                ];

                $existing = PlaceHistory::where('place_key', $key)->where('lang', $lang)->first();

                if (!$existing) {
                    PlaceHistory::create(['place_key' => $key, 'lang' => $lang] + $values);
                    $created++;
                } elseif ($this->option('update')) {
                    $existing->update($values);
                    $updated++;
                } else {
                    $skipped++;
                }
            }
        });

        $this->info("Selesai. Baru: {$created}, diperbarui: {$updated}, dilewati: {$skipped}.");

        return self::SUCCESS;
    }

    /**
     * Baca semua baris sebagai array of array. XLSX lewat PhpSpreadsheet, CSV lewat fgetcsv.
     */
    private function readRows(string $path): array
    {
        if (strtolower(pathinfo($path, PATHINFO_EXTENSION)) === 'csv') {
            $rows = [];
            $handle = fopen($path, 'r');

            while (($line = fgetcsv($handle, 0, ',', '"', '\\')) !== false) {
                $rows[] = $line;
            }

            fclose($handle);

            if (!empty($rows[0][0])) {
                $rows[0][0] = ltrim($rows[0][0], "\xEF\xBB\xBF");
            }

            return $rows;
        }

        $reader = IOFactory::createReaderForFile($path);
        $reader->setReadDataOnly(true);

        $spreadsheet = $reader->load($path);
        $sheet = $spreadsheet->getSheetByName((string) $this->option('sheet'))
            ?? $spreadsheet->getSheet(0);

        // toArray: nilai terhitung, tanpa format, indeks numerik
        return $sheet->toArray(null, true, false, false);
    }
}