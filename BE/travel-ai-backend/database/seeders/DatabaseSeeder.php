<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Buat Akun Admin (menggunakan firstOrCreate agar tidak duplikat)
        User::firstOrCreate(
            ['email' => 'admin@travel.ai'],
            [
                'name'     => 'Admin Travel AI',
                'password' => Hash::make('password123'),
            ]
        );

        // 2. Jalankan Seeder Destinasi Wisata dari Excel
        $this->call(DestinationSeeder::class);
    }
}