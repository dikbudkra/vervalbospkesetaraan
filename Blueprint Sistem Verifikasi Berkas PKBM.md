# Blueprint Sistem Verifikasi Berkas Siswa PKBM (AI-Assisted & Dapodik-Ready)

## 1. Ringkasan Eksekutif & Tujuan Sistem
Aplikasi berbasis Web/PWA untuk mempercepat dan mengotomatisasi proses verifikasi berkas pendaftaran peserta didik baru maupun mutasi pada **PKBM** (Program Paket A, Paket B, dan Paket C). 

Sistem ini menggabungkan **AI Multimodal (Gemini Flash API dengan rotasi multi-API Key)**, **Image Pre-Processing di sisi klien**, dan **Cross-Document Triangulation** untuk mengatasi kualitas scan fotokopi Kartu Keluarga (FC KK) yang kurang jelas, meminimalkan kesalahan ketik (human error), serta menghasilkan rekap data bersih yang siap diimpor ke aplikasi **Dapodik**.

---

## 2. Arsitektur Teknologi (Tech Stack)
* **Frontend:** React / Next.js atau Vite + Tailwind CSS (PWA-ready agar responsif di layar monitor desktop maupun perangkat mobile).
* **Client-Side Image Processing:** HTML5 Canvas API (untuk auto-resize, grayscale, dan peningkatan kontras sebelum upload).
* **Backend / Serverless API:** Node.js / Next.js API Routes / Google Apps Script (menangani rotasi API Key Gemini, integrasi Google Drive, dan webhook WhatsApp).
* **AI Engine:** Google Gemini Flash API (`gemini-2.5-flash` atau seri Flash terbaru) dengan `responseMimeType: "application/json"`.
* **Penyimpanan & Database:**
  * **File Dokumen Fisik:** Google Drive API (terstruktur otomatis berdasarkan Tahun Ajaran > Program > Nama Siswa).
  * **Database & Log Verifikasi:** Supabase (PostgreSQL) atau Google Sheets API.
* **Notifikasi:** WhatsApp Gateway (Fonnte / Wablas) untuk pengiriman status validasi dan *magic link* revisi berkas.

---

## 3. Alur Kerja Sistem (End-to-End Workflow)

### Tahap 1: Pendaftaran & Unggah Berkas
1. Calon siswa (via form mandiri) atau Operator PKBM menginput data awal formulir dan mengunggah berkas:
   * **Wajib Umum:** Kartu Keluarga (KK / PDF IKD), Akta Kelahiran, Pas Foto, KTP/KIA (jika ada).
   * **Khusus Paket B & C:** Ijazah / SKL jenjang sebelumnya (SD/MI untuk Paket B; SMP/MTs untuk Paket C).
   * **Khusus Mutasi/Pindahan:** Surat Pindah & Rapor terakhir.
2. **Pre-Processing Otomatis di Browser:**
   * Jika file berupa gambar (JPG/PNG), sistem otomatis mengecilkan lebar gambar ke maksimal `1400px` (menjaga ketajaman teks sekaligus menghemat token AI ~1.500 token/gambar).
   * Khusus dokumen hitam-putih/fotokopi (seperti FC KK), sistem menyediakan opsi *auto-enhance* (peningkatan kontras & ketajaman) sebelum dikirim ke server.
   * Jika file berupa **PDF Asli Dukcapil / IKD**, sistem langsung mengekstrak lapisan teks vektor (*text layer*) tanpa perlu OCR gambar.

### Tahap 2: Pemrosesan AI & Validasi Silang (Multi-API Key Rotation)
1. Semua berkas 1 siswa (KK, Ijazah, Akta) dikirim **bersamaan dalam 1 request multimodal** ke Gemini API.
2. Backend memilih API Key yang tersedia melalui **API Key Pool Manager**.
3. AI mengekstrak data dari masing-masing dokumen, melakukan *cross-check* antar-dokumen, serta menilai tingkat keterbacaan tiap kolom (`jelas`, `kurang_jelas`, `tidak_terbaca`).
4. Backend menjalankan **Rule-Based Guardrail** (validasi algoritma 16 digit NIK terhadap tanggal lahir dan jenis kelamin).

### Tahap 3: Layar Verifikasi Split-Screen (Dashboard Operator)
1. Operator membuka antrean siswa pada tampilan layar terbelah (*split-screen*):
   * **Panel Kiri (Document Viewer):** Menampilkan berkas KK, Ijazah, dan Akta secara berdampingan/tab dengan fitur *zoom*, *rotate*, dan filter kontras cepat tanpa perlu mengunduh file.
   * **Panel Kanan (Smart Checklist & Comparison):** Menampilkan tabel perbandingan antara **Data Ketikan Formulir**, **Hasil Bacaan KK**, dan **Hasil Bacaan Ijazah**.
   * Kolom yang selisih huruf atau ditandai AI sebagai `kurang_jelas` otomatis disorot warna **Kuning/Merah**.
2. Operator menentukan sumber kebenaran data final (mengacu aturan hirarki Dapodik: Nama & TTL mengacu pada Ijazah sebelumnya; NIK, No. KK, dan Alamat mengacu pada KK terbaru).

### Tahap 4: Revisi Satu Klik & Export Dapodik
1. **Jika Ada Berkas Buram/Kurang:** Operator mencentang berkas yang ditolak, memilih alasan (misal: *"FC KK terlalu buram, mohon foto ulang di tempat terang tanpa flash"*), dan menekan tombol **Kirim Revisi WA**. Siswa menerima *magic link* yang langsung membuka form unggah ulang khusus berkas tersebut.
2. **Jika Semua Berkas Valid:** Status siswa berubah menjadi `VALID_DAPODIK`. Sistem otomatis:
   * Menggabungkan seluruh berkas siswa menjadi 1 file arsip PDF (`[Nama_Siswa]_[Program]_Arsip.pdf`) di Google Drive.
   * Memasukkan data bersih siswa ke tabel rekapitulasi siap ekspor Excel/CSV sesuai format kolom Dapodik.

---

## 4. Desain Mekanisme Rotasi Multi-API Key Gemini

Untuk mengakomodasi kuota gratis (Free Tier) tanpa terkena kendala *Rate Limit* (429 Too Many Requests) saat pendaftaran gelombang tinggi, implementasikan sistem rotasi **Round-Robin dengan Auto-Failover**:

### Struktur Penyimpanan Key (Environment / Database)
Simpan 2–3 API Key pada konfigurasi server atau tabel database `api_keys`:
```json
[
  { "id": "key_1", "key": "AIzaSy...", "status": "ACTIVE", "cooldown_until": null, "usage_count": 0 },
  { "id": "key_2", "key": "AIzaSy...", "status": "ACTIVE", "cooldown_until": null, "usage_count": 0 },
  { "id": "key_3", "key": "AIzaSy...", "status": "ACTIVE", "cooldown_until": null, "usage_count": 0 }
]
```

### Logika Eksekusi (Pseudocode / TypeScript)
```typescript
async function callGeminiWithRotation(payload: any, apiKeys: ApiKeyConfig[]) {
  const now = Date.now();
  // Filter key yang tidak sedang cooldown
  const availableKeys = apiKeys.filter(
    (k) => k.status === 'ACTIVE' && (!k.cooldown_until || k.cooldown_until < now)
  );

  if (availableKeys.length === 0) {
    throw new Error("Semua API Key sedang dalam masa cooldown limit. Coba 1 menit lagi.");
  }

  // Urutkan berdasarkan usage_count paling sedikit (Load Balancing)
  availableKeys.sort((a, b) => a.usage_count - b.usage_count);

  for (const selectedKey of availableKeys) {
    try {
      const response = await fetchGeminiAPI(selectedKey.key, payload);
      
      // Berhasil: update counter penggunaan
      selectedKey.usage_count += 1;
      return response;
      
    } catch (error: any) {
      // Jika terkena Rate Limit (HTTP 429) atau Quota Exceeded
      if (error.status === 429 || error.status === 503) {
        console.warn(`Key ${selectedKey.id} limit. Melakukan rotasi ke key berikutnya...`);
        // Set cooldown 60 detik untuk key yang terkena RPM/TPM limit
        selectedKey.cooldown_until = Date.now() + 60 * 1000;
        continue; // Lanjut coba key berikutnya secara otomatis
      }
      throw error; // Lempar error jika bukan masalah limit (misal format gambar rusak)
    }
  }

  throw new Error("Gagal memproses permintaan setelah mencoba semua API Key yang tersedia.");
}
```

---

## 5. System Prompt & Skema JSON Output Gemini

Gunakan konfigurasi ini saat memanggil Gemini API (`temperature: 0.1` untuk meminimalkan halusinasi).

### System Instruction
```text
Anda adalah asisten verifikator administrasi kependudukan dan pendidikan PKBM di Indonesia. 
Tugas Anda adalah mengekstrak data dari gambar dokumen (Kartu Keluarga, Ijazah, dan/atau Akta Kelahiran) milik satu calon siswa secara akurat untuk kebutuhan input Dapodik.

ATURAN KETAT ANTI-HALUSINASI:
1. Baca teks dan angka persis seperti yang tercetak pada dokumen.
2. Jika dokumen berupa hasil scan fotokopi (FC) yang pudar, terpotong, atau buram sehingga ada digit NIK atau huruf nama yang meragukan, JANGAN MENEBAK. Tandai status keterbacaan kolom tersebut sebagai "kurang_jelas" atau "tidak_terbaca".
3. Lakukan pencocokan silang antara data pada KK dan Ijazah/Akta. Laporkan setiap perbedaan ejaan nama, tempat lahir, atau tanggal lahir pada bagian anomali.
4. Keluarkan output HANYA dalam format JSON sesuai skema yang ditentukan.
```

### Struktur JSON Output yang Diharapkan
```json
{
  "kualitas_dokumen": {
    "kk": "jelas | kurang_jelas | tidak_terbaca",
    "ijazah": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "akta": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "catatan_kualitas": "Alasan singkat jika ada dokumen yang buram/terpotong"
  },
  "data_ekstraksi": {
    "nomor_kk": { "nilai": "16 digit angka", "confidence": "jelas | kurang_jelas" },
    "nik_siswa": { "nilai": "16 digit angka", "confidence": "jelas | kurang_jelas" },
    "nisn": { "nilai": "10 digit angka atau null", "confidence": "jelas | kurang_jelas" },
    "nama_lengkap_kk": { "nilai": "NAMA SESUAI KK", "confidence": "jelas | kurang_jelas" },
    "nama_lengkap_ijazah": { "nilai": "NAMA SESUAI IJAZAH", "confidence": "jelas | kurang_jelas" },
    "tempat_lahir": { "nilai": "KOTA/KABUPATEN", "confidence": "jelas | kurang_jelas" },
    "tanggal_lahir": { "nilai": "YYYY-MM-DD", "confidence": "jelas | kurang_jelas" },
    "jenis_kelamin": { "nilai": "L | P", "confidence": "jelas | kurang_jelas" },
    "nama_ibu_kandung": { "nilai": "NAMA IBU SESUAI KK", "confidence": "jelas | kurang_jelas" },
    "nama_ayah": { "nilai": "NAMA AYAH SESUAI KK", "confidence": "jelas | kurang_jelas" },
    "alamat_lengkap": {
      "jalan_dusun": "string",
      "rt": "000",
      "rw": "000",
      "desa_kelurahan": "string",
      "kecamatan": "string",
      "kabupaten_kota": "string"
    },
    "nomor_ijazah_sebelumnya": { "nilai": "Nomor seri ijazah", "confidence": "jelas | kurang_jelas" }
  },
  "hasil_validasi_silang": {
    "is_nama_konsisten": true,
    "is_ttl_konsisten": true,
    "daftar_perbedaan": [
      "Contoh: Ejaan nama di KK 'MOHAMMAD' sedangkan di Ijazah 'MUHAMMAD'"
    ]
  }
}
```

---

## 6. Guardrail Validasi Algoritma NIK (Post-Processing)

Setelah menerima JSON dari Gemini, backend wajib menjalankan fungsi validasi matematis terhadap NIK untuk mendeteksi kesalahan baca OCR pada FC KK yang buram:

```typescript
function validateNikWithBirthDate(nik: string, birthDateIso: string, gender: 'L' | 'P'): {
  valid: boolean;
  reason?: string;
} {
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, reason: "NIK tidak berjumlah 16 digit angka." };
  }

  // Ambil digit ke-7 sampai ke-12 (index 6 s/d 12) -> format DDMMYY
  let nikDay = parseInt(nik.substring(6, 8), 10);
  const nikMonth = parseInt(nik.substring(8, 10), 10);
  const nikYearShort = nik.substring(10, 12);

  // Aturan Dukcapil: Tanggal lahir perempuan pada NIK ditambah 40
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
      reason: `Tanggal lahir di NIK (${nikDay}-${nikMonth}-${nikYearShort}) tidak cocok dengan kolom Tanggal Lahir (${day}-${month}-${expectedYearShort}). Kemungkinan AI salah baca angka pada FC KK.`
    };
  }

  return { valid: true };
}
```

---

## 7. Skema Database Utama (PostgreSQL / Supabase)

1. **`students` (Master Data Calon Siswa)**
   * `id` (UUID, Primary Key)
   * `registration_number` (String, Unique)
   * `program` (Enum: `PAKET_A`, `PAKET_B`, `PAKET_C`)
   * `entry_type` (Enum: `BARU`, `MUTASI`)
   * `status` (Enum: `PENDING_AI`, `NEEDS_REVIEW`, `REVISION_REQUESTED`, `VALID_DAPODIK`)
   * `raw_form_data` (JSONB - ketikan asli dari formulir)
   * `ai_extracted_data` (JSONB - output JSON dari Gemini)
   * `final_dapodik_data` (JSONB - data final yang sudah disetujui operator)
   * `revision_token` (String - untuk akses *magic link* revisi siswa)
   * `created_at`, `updated_at` (Timestamp)

2. **`student_documents` (Berkas Siswa)**
   * `id` (UUID, Primary Key)
   * `student_id` (FK -> `students.id`)
   * `doc_type` (Enum: `KK`, `IJAZAH`, `AKTA`, `FOTO`, `KTP_KIA`, `SURAT_PINDAH`)
   * `gdrive_file_id` (String)
   * `file_url` (String)
   * `verification_status` (Enum: `PENDING`, `VALID`, `REJECTED`)
   * `rejection_reason` (Text, Nullable)

---

## 8. Roadmap Pengembangan di Antigravity IDE
1. **Fase 1 (Core UI & Split-Screen):** Buat halaman form pendaftaran dan halaman dashboard verifikasi *split-screen* dengan *dummy data* dan penampil gambar (*zoom/rotate/contrast*).
2. **Fase 2 (Integrasi Gemini & Key Rotator):** Implementasikan API route untuk menerima unggahan gambar, menjalankan *client-side resize*, memanggil Gemini Flash API dengan rotasi 3 API key, dan menyimpan hasil JSON.
3. **Fase 3 (Guardrail & Cross-Check UI):** Pasang fungsi validasi NIK otomatis dan sorotan warna merah/kuning pada kolom yang berbeda antara Formulir, KK, dan Ijazah.
4. **Fase 4 (Google Drive & Export Dapodik):** Hubungkan penyimpanan file ke struktur folder Google Drive otomatis serta fitur ekspor rekap tabel siap Dapodik (`.xlsx` / `.csv`).