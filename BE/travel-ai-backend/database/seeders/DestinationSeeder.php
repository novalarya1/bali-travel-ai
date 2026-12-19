<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Category;
use App\Models\Destination;
use PhpOffice\PhpSpreadsheet\IOFactory;

class DestinationSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Cari File Excel
        $possibleFiles = [
            base_path('daftar_wisata_bali_2.xlsx'),
            base_path('daftar_wisata_bali.xlsx'),
        ];

        $filePath = null;
        foreach ($possibleFiles as $file) {
            if (file_exists($file)) {
                $filePath = $file;
                break;
            }
        }

        if (!$filePath) {
            $this->command->error("File Excel tidak ditemukan di root project!");
            return;
        }

        $this->command->info("Membaca file Excel: " . basename($filePath));

        // Pengaturan efisiensi membaca file Excel besar
        $reader = IOFactory::createReaderForFile($filePath);
        $reader->setReadDataOnly(true);
        $spreadsheet = $reader->load($filePath);

        // 2. Import & Map Kategori
        $categoryMapping = [];
        $sheetKategori = $spreadsheet->getSheetByName('Kategori');

        if ($sheetKategori) {
            $rowsKategori = $sheetKategori->toArray();
            array_shift($rowsKategori);

            foreach ($rowsKategori as $row) {
                if (empty($row[1])) continue;
                $categoryName = trim($row[1]);
                
                $category = Category::firstOrCreate(['name' => $categoryName]);
                $cleanKey = strtolower(preg_replace('/\s+/', ' ', $categoryName));
                $categoryMapping[$cleanKey] = $category->id;
            }
        }

        // 3. Import Data Wisata
        $sheetWisata = $spreadsheet->getSheetByName('Data Wisata') ?? $spreadsheet->getActiveSheet();
        $rowsWisata = $sheetWisata->toArray();
        array_shift($rowsWisata);

        $insertedCount = 0;

        foreach ($rowsWisata as $row) {
            $nama = isset($row[1]) ? trim($row[1]) : null;
            $kategoriNama = isset($row[2]) ? trim($row[2]) : null;
            $regency = isset($row[3]) ? trim($row[3]) : null;
            
            $ticketPriceRaw = isset($row[4]) ? trim((string)$row[4]) : null;

            if ($nama && $kategoriNama) {
                $cleanKey = strtolower(preg_replace('/\s+/', ' ', $kategoriNama));
                
                if (isset($categoryMapping[$cleanKey])) {
                    $categoryId = $categoryMapping[$cleanKey];
                } else {
                    $newCategory = Category::firstOrCreate(['name' => $kategoriNama]);
                    $categoryId = $newCategory->id;
                    $categoryMapping[$cleanKey] = $categoryId;
                }

                Destination::create([
                    'category_id'  => $categoryId,
                    'name'         => $nama,
                    'regency'      => $regency ?: '-',
                    'ticket_price' => $ticketPriceRaw ?: 'Gratis',
                ]);

                $insertedCount++;
            }
        }

        $this->command->info("BERHASIL! Total {$insertedCount} data wisata dimasukkan ke database.");
    }
}