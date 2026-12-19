# Panduan Akses Publik dengan ngrok

Project ini sudah dikonfigurasi agar Frontend (Vite) dan Backend (Laravel) dapat diakses pengguna lain cukup melalui **satu URL ngrok** (tanpa masalah CORS dan kompatibel dengan paket gratis ngrok).

## Cara Kerja

1. Semua request frontend ke `/api/...` diproxy oleh Vite (`FE/travel-ai-frontend/vite.config.js`) langsung ke Laravel backend di `http://127.0.0.1:8000`.
2. `ngrok` hanya perlu mengekspos port frontend (`5173`), sehingga pengguna lain cukup membuka satu URL HTTPS dari ngrok (misalnya `https://xxxx.ngrok-free.app`).

## Persiapan Pertama Kali (Jika Belum Pernah Setup ngrok)

1. Daftar / login di [dashboard.ngrok.com](https://dashboard.ngrok.com) untuk mendapatkan **Authtoken**.
2. Jalankan perintah berikut satu kali di terminal:
   ```powershell
   ngrok config add-authtoken <TOKEN_ANDA>
   ```
3. Pastikan database PostgreSQL (mis. melalui Laragon) sudah berjalan.

## Cara Menjalankan

### Opsi 1 — Otomatis (Direkomendasikan)

Klik ganda `start-ngrok.bat` atau jalankan di PowerShell:

```powershell
.\start-ngrok.ps1
```

Script ini akan otomatis menjalankan:
- Laravel backend di `http://127.0.0.1:8000`
- Vite frontend di `http://127.0.0.1:5173`
- `ngrok http 5173`

Salin URL **Forwarding** (`https://...ngrok-free.app`) yang muncul di layar ngrok dan bagikan ke pengguna lain.

### Opsi 2 — Manual (3 Terminal)

1. **Terminal 1 (Backend):**
   ```powershell
   cd BE\travel-ai-backend
   php artisan serve --host=127.0.0.1 --port=8000
   ```
2. **Terminal 2 (Frontend):**
   ```powershell
   cd FE\travel-ai-frontend
   npm run dev
   ```
3. **Terminal 3 (ngrok):**
   ```powershell
   ngrok http 5173
   ```

## Catatan untuk Pengguna Lain

- Pada akun ngrok gratis, pengunjung pertama kali akan melihat halaman peringatan ngrok dan cukup klik **Visit Site** satu kali untuk melanjutkan ke aplikasi.
- Setiap kali ngrok dijalankan ulang pada akun gratis, URL publiknya akan berubah (kecuali memakai static domain dari dashboard ngrok).
