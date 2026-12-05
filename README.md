# Verval BOSP Kesetaraan — Sistem Verifikasi & Validasi Data Siswa PKBM

Aplikasi web **Next.js + Google Apps Script (GAS) + Google Sheets + Google Drive + Gemini Flash API** untuk mempercepat dan memvalidasi keabsahan data siswa penerima **BOSP Kesetaraan** (Program Paket A, Paket B, dan Paket C).

## Infrastruktur Proyek
- **Repositori GitHub:** `https://github.com/dikbudkra/vervalbospkesetaraan`
- **Folder Induk Google Drive:** [Verifikasi BOSP Kesetaraan](https://drive.google.com/drive/folders/14x7MMem6c13vI7m6npG3_uCrGY5vLg2X) (`14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`)

## Fitur Utama
1. **6 Berkas Wajib BOSP:** Formulir Pendaftaran, KK, Akta Kelahiran, Ijazah Jenjang Sebelumnya *(otomatis tidak wajib untuk Paket A)*, Buku Induk Siswa, dan Daftar Hadir/Presensi.
2. **Portal Operator PKBM:**
   - Login dengan **Username = Nama PKBM** & **Password Awal = NPSN** (wajib ganti password saat login pertama).
   - **Download Template & Import Excel Minimalis** (`Paket`, `Tingkat`, `Rombel`, `Nama`, `NISN`); NIK, No. KK, TTL, dan Nama Ibu diekstrak otomatis AI dari KK & Akta.
   - **Bulk Drag & Drop + Auto-Matching** (`NISN` / `Nama`), **Toggle `Per Siswa` vs `Kolektif`** (Buku Induk & Daftar Hadir), **Pre-Upload Blur & Brightness Check**, **Auto-Enhance Kontras**, serta **Auto-Gabung Multi-Foto ke 1 PDF**.
3. **Portal Admin / Verifikator Dinas:**
   - **Layar Verifikasi Split-Screen 6 Tab** lengkap dengan Zoom, Rotate, High-Contrast Filter, Penanda **Dokumen Pengganti Sah** (SKPI / KTP-Suket Lahir Dewasa), dan **Keyboard Shortcuts Kilat** (`1-6`, `A`, `R`, `X`, `←/→`, `Space`).
   - **Manajemen Akun & Password PKBM** (lihat password awal/reset, reset ke NPSN, ganti password custom, serta **Kunci Finalisasi PKBM**).
   - **Radar Anomali Global (Lintas PKBM):** Deteksi NIK ganda, NISN ganda, dan file SHA-256 identik antar-PKBM.
   - **1 Batch Magic Link Revisi per PKBM:** Berlaku 7 hari + verifikasi singkat NPSN, menampilkan hanya berkas bermasalah dengan opsi Bulk Re-Upload & Kamera HP.
   - **Export Excel Rekap & Berita Acara BOSP (PDF)** yang otomatis diarsipkan ke folder Drive `00_BERITA_ACARA_PDF`.
4. **Privasi & Keamanan (UU PDP):** File di Google Drive tetap **Private**, diakses lewat Authenticated Proxy (`/api/files/[fileId]`).

## Menjalankan Secara Lokal
```bash
cp .env.example .env.local
npm install
npm run dev
```
Buka `http://localhost:3000`. Jika `GAS_WEBAPP_URL` dan `GEMINI_API_KEYS` belum diisi, aplikasi otomatis berjalan menggunakan **Local Fallback Storage** dan **Mode Simulasi AI** agar langsung bisa diuji penuh.

## Setup Google Apps Script (Produksi)
Lihat panduan lengkap pada [`gas/README_SETUP_GAS.md`](./gas/README_SETUP_GAS.md).
