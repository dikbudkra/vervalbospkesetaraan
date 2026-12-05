# Blueprint Sistem Verifikasi & Validasi Data Siswa PKBM (Verifikasi BOSP Kesetaraan)

> Dokumen ini merupakan blueprint final yang menyempurnakan [Blueprint Sistem Verifikasi Berkas PKBM.md](file:///home/jemprot/ProductJP/Verif%20BOSP%20Kesetaraan/Blueprint%20Sistem%20Verifikasi%20Berkas%20PKBM.md) khusus untuk kebutuhan **Verifikasi dan Validasi (Verval) Data Siswa Penerima BOSP Kesetaraan** (Program Paket A, Paket B, dan Paket C).

### Referensi Infrastruktur Proyek
* **Folder Google Drive Induk:** [Verifikasi BOSP Kesetaraan](https://drive.google.com/drive/folders/14x7MMem6c13vI7m6npG3_uCrGY5vLg2X) (`Folder ID: 14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`)
* **Repositori GitHub:** `https://github.com/dikbudkra/vervalbospkesetaraan`

---

## 1. Ringkasan Eksekutif & Tujuan Sistem

Aplikasi berbasis Web/PWA dengan **2 Portal (Portal Operator PKBM & Portal Admin/Verifikator Dinas)** untuk memverifikasi dan memvalidasi keabsahan siswa penerima **BOSP (Bantuan Operasional Satuan Pendidikan) Kesetaraan**.

### Fokus Utama Verifikasi BOSP (4 Pilar)
1. **Eksistensi & Identitas Sah:** Siswa benar-benar ada; identitas kependudukan cocok antara **Formulir Pendaftaran**, **Kartu Keluarga (KK)**, dan **Akta Kelahiran**.
2. **Syarat Jenjang Pendidikan:** Memiliki **Ijazah Jenjang Sebelumnya** yang sah (wajib untuk Paket B & Paket C; **tidak wajib untuk Paket A**).
3. **Tercatat Resmi di Satuan Pendidikan:** Terdaftar pada **Buku Induk Siswa** PKBM.
4. **Aktif Belajar di PKBM:** Terbukti mengikuti proses pembelajaran melalui **Daftar Hadir (Presensi)** dengan tingkat kehadiran memenuhi ambang batas (*threshold*) BOSP — bukan siswa fiktif/titipan.

---

## 2. Arsitektur Teknologi & Standar UX

* **Frontend & API Proxy:** **Next.js (App Router, TypeScript, Tailwind CSS)** — disimpan di GitHub (`dikbudkra/vervalbospkesetaraan`) dan siap deploy gratis di Vercel.
* **Standar UX & Animasi:**
  * **Skeleton Loading:** Ditampilkan saat memuat tabel ratusan siswa, antrean verifikasi, dan pratinjau dokumen di *Split-Screen Viewer*.
  * **Motion (`framer-motion`):** Transisi halus pada panel *split-screen*, pergantian 6 tab berkas, modal revisi, dan kartu status.
* **Client-Side Processing (Di Browser):**
  * **HTML5 Canvas API:** Auto-resize gambar (maks. `1400px`), peningkatan kontras/ketajaman (*auto-enhance* untuk fotokopi buram), serta **Pre-Upload Blur & Brightness Check** agar foto buram/gelap langsung ditolak sebelum terkirim.
  * **SheetJS (`xlsx`):** Download template Excel minimalis, import massal daftar siswa, dan export laporan hasil verifikasi.
  * **`pdf-lib` / `jspdf`:** **Auto-gabung multi-foto menjadi 1 PDF** (misal Form Pendaftaran 2 halaman atau Daftar Hadir beberapa bulan), preview PDF, serta cetak **Berita Acara Verifikasi BOSP (PDF)**.
* **Privasi & Keamanan Dokumen (UU PDP):**
  * File di Google Drive tetap **Private** (tidak dibuat *Anyone with the link*). Preview berkas di Portal PKBM, Split-Screen Admin, maupun Magic Link diakses melalui **Authenticated Proxy Route (`/api/files/[id]`)** yang mengecek sesi login atau token Magic Link sah.
  * **Magic Link Revisi** memiliki masa berlaku otomatis **7 hari** (dapat diperpanjang Admin) dan verifikasi singkat **8 digit NPSN PKBM** saat pertama dibuka di perangkat baru.
* **Backend Penyimpanan & Database:** **Google Apps Script (GAS Web App — `gas/Code.gs`)** yang terhubung langsung ke:
  * **Google Sheets (`Database_Verval_BOSP_Kesetaraan`):** Menyimpan akun PKBM, data siswa, status 6 berkas, batch revisi, dan audit trail verifikator. Dilengkapi **`LockService`** agar aman saat banyak PKBM mengakses bersamaan.
  * **Google Drive (Folder Induk `14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`):** Penyimpanan arsip berkas terstruktur otomatis.
  * **Local Fallback Adapter:** Jika `GAS_WEBAPP_URL` belum diisi saat pengembangan/testing lokal, Next.js otomatis menggunakan penyimpanan lokal (`data/` + `uploads/`).
* **Pengaman Limit GAS:** Upload massal dikirim melalui **antrean bertahap (*resumable queue* 2–3 file per batch)** setelah gambar dikompresi di browser (~150–300 KB/file) agar GAS tidak pernah terkena *timeout* atau *concurrency limit*.
* **AI Engine:** Google Gemini Flash API (`gemini-2.5-flash` atau seri Flash terbaru) di server Next.js dengan **Rotasi 2–3 API Key** (`GEMINI_API_KEYS` di Environment Variables server) + fallback **Mode Simulasi AI** saat testing tanpa API Key.
* **Notifikasi:** Format pesan WhatsApp siap kirim / WhatsApp Gateway untuk pengiriman **1 Batch Magic Link Revisi per PKBM**.

---

## 3. Sistem Autentikasi & Manajemen Akun

Semua akses utama menggunakan **Username & Password** dengan sesi cookie aman (`HMAC-SHA256`):

1. **Akun Operator PKBM:**
   * **Username:** Nama PKBM (ditetapkan oleh Admin Dinas).
   * **Password Standar Awal:** **NPSN masing-masing PKBM**.
   * **Wajib Ganti Password Pertama:** Saat PKBM login pertama kali (`must_change_password = true`), sistem langsung mengarahkan ke halaman **Ganti Password Baru** sebelum bisa masuk ke dashboard upload.
2. **Akun Admin / Verifikator Dinas:**
   * Login dengan **Username & Password Admin**.
   * Memiliki menu khusus **Manajemen Akun & Password PKBM**:
     * Tambah / edit data PKBM (Nama PKBM, NPSN, Kecamatan, No. WA Operator).
     * Melihat daftar PKBM beserta status passwordnya (masih default NPSN / sudah diganti) serta melihat password awal/reset yang ditetapkan.
     * Tombol **Reset Password ke NPSN** (otomatis mengaktifkan kembali `must_change_password = true`) atau **Ganti Password PKBM** sesuai kemauan Admin.
3. **Akses Khusus Revisi (Batch Magic Link):**
   * Operator PKBM dapat membuka halaman perbaikan berkas langsung dari **1 Batch Magic Link** yang dikirim Admin Dinas tanpa perlu mencari siswa satu per satu.

---

## 4. Struktur Folder Google Drive Otomatis

Di dalam 1 folder induk **Verifikasi BOSP Kesetaraan** (`14x7MMem6c13vI7m6npG3_uCrGY5vLg2X`), `gas/Code.gs` otomatis menata seluruh file seperti berikut:

```text
📁 Verifikasi BOSP Kesetaraan (Folder Induk: 14x7MMem6c13vI7m6npG3_uCrGY5vLg2X)
├── 📊 Database_Verval_BOSP_Kesetaraan            <-- 1 Spreadsheet utama (7 Sheet)
└── 📁 [Periode_Aktif, misal: 2026_Tahap_1]       <-- Pemisah Multi-Periode / Tahun Anggaran BOSP
    ├── 📁 00_BERITA_ACARA_PDF                    <-- PDF Berita Acara Verifikasi BOSP per PKBM
    └── 📁 PKBM_[Nama_PKBM]
        ├── 📁 Paket_A
        ├── 📁 Paket_B
        └── 📁 Paket_C
            └── 📁 Tingkat_[Kelas]
                ├── 📁 00_Kolektif_Rombel         <-- Buku Induk / Daftar Hadir (mode Kolektif)
                └── 📁 [Nama_Siswa]_[NISN/ID]     <-- 1 folder rapi per siswa
                    ├── 01_Form_Pendaftaran.pdf   <-- (Auto-gabung PDF jika multi-foto)
                    ├── 02_KK.jpg
                    ├── 03_Akta_Kelahiran.jpg
                    ├── 04_Ijazah_Sebelumnya.pdf  <-- (Atau SKPI untuk Dokumen Pengganti Sah)
                    ├── 05_Buku_Induk.pdf         <-- (jika mode Per Siswa)
                    └── 06_Daftar_Hadir.pdf       <-- (jika mode Per Siswa, auto-gabung multi-bulan)
```

* **Aturan Anti-Sampah:** Saat berkas ditolak dan PKBM mengunggah ulang berkas pengganti (baik lewat portal maupun Magic Link), file lama otomatis dipindahkan ke Trash Google Drive sehingga folder siswa selalu berisi 6 berkas final yang bersih.

---

## 5. Kelengkapan 6 Berkas Wajib Verifikasi BOSP

| No | Jenis Berkas | Lingkup Upload | Aturan Wajib & Tujuan Verifikasi |
| :--- | :--- | :--- | :--- |
| **1** | **Formulir Pendaftaran** | Per Siswa | Wajib untuk semua Paket. Membuktikan pendaftaran resmi di PKBM (tanda tangan siswa/wali, tanggal daftar, pilihan Paket & Tingkat). |
| **2** | **Kartu Keluarga (KK)** | Per Siswa | Wajib. Sumber ekstraksi utama **NIK (16 digit), Nomor KK, Nama, TTL, Jenis Kelamin, Nama Ibu Kandung, dan Alamat**. |
| **3** | **Akta Kelahiran** | Per Siswa | Wajib. Validasi silang Nama, TTL, dan Nama Orang Tua (mencegah manipulasi usia/identitas). |
| **4** | **Ijazah Jenjang Sebelumnya** | Per Siswa | **Wajib untuk Paket B & C** (SD/MI/Paket A untuk Paket B; SMP/MTs/Paket B untuk Paket C). **Otomatis ditandai "Tidak Wajib" untuk Paket A.** |
| **5** | **Buku Induk Siswa** | **Toggle:** Per Siswa **atau** Kolektif (1 File Rombel/Semua) | Wajib. Membuktikan siswa tercatat resmi dalam registrasi induk PKBM (Nomor Induk, Tanggal Masuk, Riwayat Program/Tingkat). |
| **6** | **Daftar Hadir / Presensi** | **Toggle:** Per Siswa **atau** Kolektif (1 File Rombel/Semua) | Wajib. Membuktikan siswa aktif belajar dan memenuhi **ambang batas minimal kehadiran BOSP** (configurable di Admin, default `>= 50%`). |

---

## 6. Alur Upload Massal PKBM (Cepat & Anti-Ribet)

### Langkah A: Download Template & Import Excel Minimalis
1. Operator PKBM mengunduh template resmi (**Tombol Download Template `.xlsx`**) atau menyiapkan Excel sederhana dengan **5 kolom inti saja**:
   * **`Paket`** (`A` / `B` / `C`)
   * **`Tingkat`** (misal: `Kelas 4–12` atau `Tingkatan`)
   * **`Rombel`** *(opsional, jika ada)*
   * **`Nama`** (Nama Lengkap Siswa)
   * **`NISN`** *(opsional jika belum punya, namun disarankan)*
2. Data detail kependudukan (**NIK, No. KK, TTL, Gender, Nama Ibu, Alamat**) **tidak perlu diketik di Excel** — otomatis diambil AI dari **KK & Akta Kelahiran**.
3. Sistem mengelompokkan siswa per **Paket → Tingkat → Rombel** dan mengecek duplikasi NISN/Nama di file Excel secara instan.

### Langkah B: Upload Berkas (3 Mode Fleksibel)
1. **Bulk Drag & Drop + Auto-Matching:**
   * Operator pilih jenis berkas lalu *drag-and-drop* puluhan/ratusan file sekaligus.
   * **Smart Matcher:** Mencocokkan nama file berbasis **NISN** atau **Nama Siswa** ke daftar siswa dari Excel. Jika nama file acak (`IMG_001.jpg`), tersedia pratinjau cepat / AI Vision Matching untuk mencocokkan ke siswa terkait.
2. **Toggle `Per Siswa` vs `1 File untuk Rombel/Semua` (Khusus Buku Induk & Daftar Hadir):**
   * **Per Siswa:** Untuk PKBM yang memfoto halaman buku induk atau lembar presensi satu per satu per anak (mendukung *Bulk Drag & Drop*).
   * **1 File untuk Rombel / Semua:** Untuk PKBM yang menggabung absen/buku induk dalam 1 file PDF per rombel/angkatan — upload sekali, tertaut otomatis ke seluruh siswa di kelompok tersebut.
3. **Upload Satuan & Batch Magic Link Revisi:**
   * Tersedia tombol upload di tiap baris siswa.
   * Jika banyak berkas ditolak oleh Admin Dinas, PKBM menerima **1 Batch Magic Link Revisi** yang hanya menampilkan berkas bermasalah (bisa difilter per Paket, Tingkat, atau Jenis Berkas), mendukung **Bulk Drag & Drop Revisi** maupun **Foto Langsung dari Kamera HP**.

### Langkah C: Pre-Processing & Deteksi Buram di Browser
* **Pre-Upload Blur & Brightness Check:** Browser mengecek resolusi minimum, kecerahan, dan ketajaman gambar sebelum dikirim. Foto terlalu gelap/buram langsung diberi peringatan agar difoto ulang sebelum masuk ke Admin Dinas.
* **Auto-Resize & Enhance:** Gambar diperkecil maks `1400px` dan dipertajam kontrasnya agar teks fotokopi terbaca jelas sekaligus ringan saat masuk antrean upload (2–3 file/batch ke GAS).

---

## 7. Alur Proses Verifikasi & Validasi (Admin Dinas)

### Tahap 1: Ekstraksi AI (Gemini Flash + Rotasi Multi-API Key)
* Diproses secara **inkremental** (hanya untuk siswa baru atau berkas yang baru diganti agar hemat kuota API Key).
* AI mengekstrak data dari 6 dokumen siswa, menilai keterbacaan tiap berkas (`jelas`, `kurang_jelas`, `tidak_terbaca`), melakukan **Cross-Document Triangulation** (`Excel` vs `Form` vs `KK` vs `Akta` vs `Ijazah` vs `Buku Induk`), dan membaca **persentase kehadiran** pada Daftar Hadir.

### Tahap 2: Post-AI Guardrail & Radar Anomali (Rule-Based)
Begitu AI mengekstrak NIK & data dokumen, backend menjalankan pemeriksaan matematis otomatis:
1. **Validasi Algoritma NIK (16 Digit):** Mencocokkan digit ke-7 s/d 12 NIK (`DDMMYY`, +40 untuk perempuan) terhadap Tanggal Lahir dan Jenis Kelamin hasil bacaan KK/Akta.
2. **Deteksi Duplikasi Lintas Siswa & Lintas PKBM:**
   * Mendeteksi **NIK ganda** atau **NISN ganda** di dalam satu PKBM maupun **antar-PKBM** (mencegah *double funding* BOSP).
   * Mendeteksi **file identik (SHA-256 hash sama)** yang dipakai untuk dua siswa berbeda.
3. **Pengecekan Syarat Jenjang & Kehadiran:**
   * Paket A otomatis lolos syarat ijazah (`Tidak Wajib`).
   * Paket B/C wajib memiliki ijazah jenjang sebelumnya yang sesuai.
   * Siswa dengan kehadiran di bawah **Ambang Batas Kehadiran BOSP** (setting Admin) otomatis diberi bendera peringatan.

### Tahap 3: Layar Verifikasi Split-Screen (6 Tab Berkas + Shortcut Kilat)
Antrean siswa otomatis mengutamakan siswa yang memiliki **Anomali / Perlu Review** di posisi paling atas:
* **Panel Kiri (Multi-Document Viewer):**
  * **6 Tab Berkas:** `[1: Form Pendaftaran]` `[2: KK]` `[3: Akta]` `[4: Ijazah]` `[5: Buku Induk]` `[6: Daftar Hadir]`.
  * Kontrol **Zoom (`+`/`-`), Rotate (`Space`), Filter Kontras/Tajam**, serta tombol **Auto-Jump ke Halaman Siswa** untuk dokumen kolektif.
* **Panel Kanan (Kartu Validasi 4 Pilar BOSP):**
  * Tabel perbandingan otomatis 6 sumber data (selisih disorot **Kuning/Merah**).
  * Penanda **Dokumen Pengganti Sah** (checkbox *"SKPI / Pengganti Ijazah"* atau *"KTP / Suket Lahir untuk Warga Belajar Dewasa"*) agar kasus sah lapangan tercatat rapi tanpa ditolak kaku.
  * Ringkasan persentase kehadiran & indikator ambang batas BOSP.
  * **Aksi 1 Klik & Keyboard Shortcut Kilat:**
    * **`A` — SETUJUI (`VALID_BOSP`)** & otomatis lanjut ke siswa berikutnya.
    * **`R` — TANDAI REVISI (`PERLU_REVISI`):** Centang berkas bermasalah + pilih alasan standar. Setelah selesai memeriksa 1 PKBM, klik **Kirim 1 Batch Magic Link Revisi PKBM** via WhatsApp.
    * **`X` — TOLAK / TMS (`TMS_REJECTED`):** Wajib isi catatan alasan untuk audit.
    * **`←` / `→`:** Pindah cepat ke siswa sebelumnya / berikutnya.
* **Panel "Radar Anomali Global (Lintas PKBM)":**
  * Menu khusus di Portal Admin Dinas yang menampilkan perbandingan berdampingan (*PKBM A vs PKBM B*) untuk setiap **NIK Ganda antar-PKBM**, **NISN Ganda antar-PKBM**, dan **File Hash SHA-256 Identik antar-PKBM** guna mencegah *double funding* BOSP.

---

## 8. Hasil Verifikasi, Finalisasi (Lock) & Pelaporan

1. **Dashboard Rekapitulasi Real-Time:** Progres per PKBM & per Paket A/B/C (`Total Usulan`, `VALID_BOSP`, `PERLU_REVISI`, `TMS_REJECTED`, dan `Anomali Lintas PKBM`).
2. **Fitur Kunci Data (Finalisasi / Lock PKBM):** Setelah verifikasi & Berita Acara disahkan, Admin Dinas dapat **mengunci PKBM** sehingga operator PKBM tidak dapat mengubah atau menghapus berkas lagi (menjamin integritas audit BPK/Inspektorat).
3. **Export Laporan Excel/CSV:** Rekap *by-name by-address* lengkap (termasuk NIK, No. KK, TTL, Nama Ibu hasil validasi KK/Akta), status 6 berkas, persentase kehadiran, catatan anomali, dan keputusan final.
4. **Cetak Berita Acara Verifikasi BOSP (PDF):** Dokumen resmi siap tanda tangan Tim Verifikator & Kepala PKBM, otomatis tersimpan ke folder `00_BERITA_ACARA_PDF` di Google Drive.
5. **Audit Trail Lengkap:** Setiap aksi verifikasi tercatat di Sheet `verification_logs` (petugas, waktu, status sebelum/sesudah, dan alasan).

---

## 9. Mekanisme Rotasi Multi-API Key Gemini & Guardrail NIK

### API Key Pool Manager (Round-Robin + Auto-Failover)
```typescript
interface ApiKeyConfig {
  id: string;
  key: string;
  status: 'ACTIVE' | 'DISABLED';
  cooldown_until: number | null;
  usage_count: number;
}

async function callGeminiWithRotation(payload: unknown, apiKeys: ApiKeyConfig[]) {
  const now = Date.now();
  const availableKeys = apiKeys.filter(
    (k) => k.status === 'ACTIVE' && (!k.cooldown_until || k.cooldown_until < now)
  );

  if (availableKeys.length === 0) {
    throw new Error('Semua API Key sedang cooldown limit. Antrean akan dicoba ulang otomatis.');
  }

  availableKeys.sort((a, b) => a.usage_count - b.usage_count);

  for (const selectedKey of availableKeys) {
    try {
      const response = await fetchGeminiAPI(selectedKey.key, payload);
      selectedKey.usage_count += 1;
      return response;
    } catch (error: any) {
      if (error.status === 429 || error.status === 503) {
        selectedKey.cooldown_until = Date.now() + 60 * 1000; // Cooldown 60 detik
        continue;
      }
      throw error;
    }
  }

  throw new Error('Gagal memproses permintaan setelah mencoba semua API Key.');
}
```

### Guardrail Validasi Algoritma NIK (Post-AI)
```typescript
function validateNikWithBirthDate(
  nik: string,
  birthDateIso: string,
  gender: 'L' | 'P'
): { valid: boolean; reason?: string } {
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, reason: 'NIK tidak berjumlah 16 digit angka.' };
  }

  let nikDay = parseInt(nik.substring(6, 8), 10);
  const nikMonth = parseInt(nik.substring(8, 10), 10);
  const nikYearShort = nik.substring(10, 12);

  if (gender === 'P') {
    nikDay -= 40;
  }

  const [year, month, day] = birthDateIso.split('-');
  const expectedDay = parseInt(day, 10);
  const expectedMonth = parseInt(month, 10);
  const expectedYearShort = year.substring(2, 4);

  if (nikDay !== expectedDay || nikMonth !== expectedMonth || nikYearShort !== expectedYearShort) {
    return {
      valid: false,
      reason: `Tanggal lahir di NIK (${nikDay}-${nikMonth}-${nikYearShort}) tidak cocok dengan Tanggal Lahir (${day}-${month}-${expectedYearShort}).`
    };
  }

  return { valid: true };
}
```

---

## 10. System Prompt & Skema JSON Output Gemini (6 Berkas BOSP)

Gunakan `temperature: 0.1` dan `responseMimeType: "application/json"`:

### System Instruction
```text
Anda adalah asisten verifikator data siswa PKBM untuk keperluan audit BOSP Kesetaraan di Indonesia.
Tugas Anda adalah mengekstrak data dan memvalidasi konsistensi dokumen siswa dari:
1. Formulir Pendaftaran PKBM
2. Kartu Keluarga (KK)
3. Akta Kelahiran
4. Ijazah Jenjang Sebelumnya (tidak wajib jika siswa Paket A)
5. Buku Induk Siswa
6. Daftar Hadir / Presensi Siswa

ATURAN KETAT ANTI-HALUSINASI:
1. Baca teks, angka, dan tanda kehadiran persis seperti yang tercetak/tertulis pada dokumen.
2. Jika dokumen buram, terpotong, atau tulisannya tidak jelas, JANGAN MENEBAK. Tandai confidence sebagai "kurang_jelas" atau "tidak_terbaca".
3. Lakukan pencocokan silang antar-dokumen (Form Pendaftaran vs KK vs Akta vs Ijazah vs Buku Induk) dan laporkan setiap perbedaan ejaan nama, NIK, tempat/tanggal lahir, atau nama ibu kandung.
4. Pada Daftar Hadir, cari baris nama siswa target, hitung jumlah hadir/tidak hadir, atau tandai jika nama siswa tidak ditemukan pada daftar hadir tersebut.
5. Keluarkan output HANYA dalam format JSON sesuai skema yang ditentukan.
```

### Struktur JSON Output
```json
{
  "kualitas_dokumen": {
    "form_pendaftaran": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "kk": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "akta": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "ijazah": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan | tidak_wajib_paket_a",
    "buku_induk": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "daftar_hadir": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "catatan_kualitas": "Ringkasan kendala keterbacaan jika ada"
  },
  "data_ekstraksi": {
    "nomor_kk": { "nilai": "16 digit angka", "confidence": "jelas | kurang_jelas" },
    "nik_siswa": { "nilai": "16 digit angka", "confidence": "jelas | kurang_jelas" },
    "nisn": { "nilai": "10 digit angka atau null", "confidence": "jelas | kurang_jelas" },
    "nama_form_pendaftaran": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "nama_kk": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "nama_akta": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "nama_ijazah": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "nama_buku_induk": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "tempat_lahir": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "tanggal_lahir": { "nilai": "YYYY-MM-DD", "confidence": "jelas | kurang_jelas" },
    "jenis_kelamin": { "nilai": "L | P", "confidence": "jelas | kurang_jelas" },
    "nama_ibu_kandung": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "alamat_singkat": { "nilai": "string", "confidence": "jelas | kurang_jelas" },
    "tanggal_daftar_form": { "nilai": "YYYY-MM-DD atau null", "confidence": "jelas | kurang_jelas" },
    "tanda_tangan_form": true,
    "jenjang_ijazah_sebelumnya": { "nilai": "SD | MI | PAKET_A | SMP | MTS | PAKET_B | null", "confidence": "jelas | kurang_jelas" },
    "nomor_ijazah_sebelumnya": { "nilai": "string atau null", "confidence": "jelas | kurang_jelas" },
    "nomor_induk_pkbm": { "nilai": "string atau null", "confidence": "jelas | kurang_jelas" },
    "tanggal_masuk_pkbm": { "nilai": "YYYY-MM-DD atau null", "confidence": "jelas | kurang_jelas" }
  },
  "analisis_kehadiran": {
    "nama_ditemukan_di_absen": true,
    "periode_terbaca": "Contoh: Juli - Desember 2026",
    "total_pertemuan_tercatat": 12,
    "jumlah_hadir": 10,
    "jumlah_tidak_hadir": 2,
    "persentase_hadir": 83,
    "indikasi_janggal": "null atau keterangan jika tanda tangan identik/kolom kosong/tidak aktif"
  },
  "hasil_validasi_silang": {
    "is_identitas_konsisten": true,
    "is_jenjang_ijazah_sesuai": true,
    "is_tercatat_buku_induk": true,
    "is_aktif_daftar_hadir": true,
    "skor_kelayakan_otomatis": 95,
    "daftar_anomali": [
      "Contoh: Ejaan nama di KK 'MOHAMMAD' sedangkan di Ijazah 'MUHAMMAD'"
    ]
  }
}
```

---

## 11. Skema Database Google Sheets (`Database_Verval_BOSP_Kesetaraan`)

Dibuat otomatis oleh fungsi `setupDatabase()` di `gas/Code.gs`:

1. **Sheet `pkbm_accounts`**
   * `id`, `nama_pkbm`, `username`, `npsn`, `password_hash`, `display_initial_password`, `must_change_password`, `kecamatan`, `wa_operator`, `is_locked`, `updated_at`
2. **Sheet `students`**
   * `id`, `pkbm_id`, `paket` (`A`/`B`/`C`), `tingkat`, `rombel`, `nama`, `nisn`, `nik`, `no_kk`, `tempat_lahir`, `tanggal_lahir`, `jenis_kelamin`, `nama_ibu`, `bosp_status` (`DRAFT`/`PENDING_AI`/`READY_TO_VERIFY`/`REVISION_REQUESTED`/`VALID_BOSP`/`TMS_REJECTED`), `attendance_pct`, `ai_json`, `anomaly_flags`, `verifier_notes`, `updated_at`
3. **Sheet `student_documents`**
   * `id`, `student_id`, `doc_type` (`FORM_PENDAFTARAN`/`KK`/`AKTA`/`IJAZAH`/`BUKU_INDUK`/`DAFTAR_HADIR`), `upload_mode` (`PER_SISWA`/`KOLEKTIF`), `file_hash`, `gdrive_file_id`, `file_url`, `verification_status` (`PENDING`/`VALID`/`REJECTED`), `rejection_reason`, `updated_at`
4. **Sheet `collective_documents`**
   * `id`, `pkbm_id`, `paket`, `tingkat`, `rombel`, `doc_type` (`BUKU_INDUK`/`DAFTAR_HADIR`), `periode`, `gdrive_file_id`, `file_url`, `ai_page_index_json`, `updated_at`
5. **Sheet `revision_batches` (Batch Magic Link Revisi per PKBM)**
   * `token`, `pkbm_id`, `created_by`, `created_at`, `expires_at`, `status` (`OPEN`/`SUBMITTED`/`CLOSED`)
6. **Sheet `verification_logs` (Audit Trail) & `app_settings`**
   * `verification_logs`: `id`, `student_id`, `pkbm_id`, `verifier_username`, `prev_status`, `new_status`, `notes`, `created_at`
   * `app_settings`: `key`, `value` (contoh: `min_attendance_pct = 50`, `active_period = "2026 - Tahap 1"`)

---

## 12. Roadmap Pengembangan Bertahap

1. **Fase 1: Fondasi Next.js, Auth & GAS Backend (`gas/Code.gs`)**
   * Setup Next.js + Tailwind CSS + Motion + Skeleton Loading.
   * Implementasi login PKBM (Nama PKBM + NPSN + wajib ganti password pertama), login Admin, dan menu Manajemen Password PKBM.
   * Buat `gas/Code.gs` (dengan `LockService` & struktur folder Drive otomatis) + Local Fallback Adapter.
2. **Fase 2: Portal PKBM (Template Excel, Bulk Drag & Drop, Toggle & Pre-Check Buram)**
   * Tombol Download Template Excel minimalis (`Paket, Tingkat, Rombel, Nama, NISN`) & Import Massal.
   * Bulk Drag & Drop + Auto-Matching (`NISN`/`Nama`), Toggle `Per Siswa` vs `Kolektif` untuk Buku Induk & Daftar Hadir, serta Client-Side Blur/Brightness Check & Upload Queue.
3. **Fase 3: Mesin AI Gemini Multi-Key & Guardrail Validasi**
   * Implementasi rotasi 2–3 API Key Gemini (inkremental) + Mode Simulasi.
   * Post-AI Guardrail 16 digit NIK, pengecualian Ijazah Paket A, deteksi NIK/NISN ganda lintas PKBM, deteksi file hash duplikat, dan cek ambang batas kehadiran.
4. **Fase 4: Dashboard Split-Screen 6 Tab, Batch Magic Link, Lock Data & Export Berita Acara**
   * Layar verifikasi *split-screen* 6 tab (zoom/rotate/contrast/auto-jump), aksi 1 klik, dan **1 Batch Magic Link Revisi per PKBM**.
   * Fitur Kunci PKBM (Finalisasi), Export Rekap Excel, Generator **Berita Acara BOSP (PDF)**, dan Audit Trail.
