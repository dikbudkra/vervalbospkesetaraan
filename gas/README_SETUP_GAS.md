# Panduan Setup Google Apps Script (GAS) — Verval BOSP Kesetaraan

1. Buka [script.google.com](https://script.google.com) menggunakan akun Google yang memiliki akses **Editor** ke folder Drive **Verifikasi BOSP Kesetaraan** (`14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`).
2. Klik **New Project** → beri nama `Backend Verval BOSP Kesetaraan`.
3. Hapus kode bawaan di `Code.gs`, lalu tempel seluruh isi file [`gas/Code.gs`](./Code.gs).
4. Buka **Project Settings (ikon gerigi)** → **Script Properties** → tambahkan:
   - `GAS_SECRET_KEY`: isi sama dengan `GAS_SECRET_KEY` di `.env.local` / Vercel (default: `bosp-kesetaraan-secret-2026`).
   - `ROOT_DRIVE_FOLDER_ID`: `14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`
5. Kembali ke editor, pilih fungsi `setupDatabase` pada dropdown toolbar atas lalu klik **Run** (izinkan akses Google Drive & Google Sheets).
   - Otomatis akan terbuat Spreadsheet `Database_Verval_BOSP_Kesetaraan` beserta 7 Sheet di dalam folder Drive induk.
6. Klik **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** *(semua request tetap diverifikasi menggunakan `GAS_SECRET_KEY`, dan file Drive tetap **Private** tidak dibuka publik)*
7. Salin **Web App URL** (`https://script.google.com/macros/s/.../exec`) lalu masukkan ke `GAS_WEBAPP_URL` di `.env.local` atau Vercel Environment Variables.
