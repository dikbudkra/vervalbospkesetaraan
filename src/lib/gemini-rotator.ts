import { GoogleGenAI } from '@google/genai';
import type { AiValidationResult, DocType, Student } from '@/types/bosp';
import { isIjazahRequired } from './validators';

export interface ApiKeySlot {
  id: string;
  key: string;
  status: 'ACTIVE' | 'DISABLED';
  cooldown_until: number | null;
  usage_count: number;
  last_error?: string;
}

const SYSTEM_INSTRUCTION = `Anda adalah asisten verifikator data siswa PKBM untuk keperluan audit BOSP Kesetaraan di Indonesia.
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
5. Keluarkan output HANYA dalam format JSON yang valid sesuai skema yang diminta.`;

let keyPool: ApiKeySlot[] | null = null;

function initKeyPool(): ApiKeySlot[] {
  if (keyPool) return keyPool;
  const raw = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  const keys = raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  keyPool = keys.map((key, idx) => ({
    id: `key_${idx + 1}`,
    key,
    status: 'ACTIVE',
    cooldown_until: null,
    usage_count: 0,
  }));
  return keyPool;
}

export const AUTO_FLASH_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];

let activeResolvedModel = AUTO_FLASH_MODELS[0];

export function getKeyPoolSummary() {
  const pool = initKeyPool();
  const now = Date.now();
  return {
    mode: pool.length > 0 ? ('GEMINI' as const) : ('SIMULATOR' as const),
    model: activeResolvedModel,
    keys: pool.map((k, idx) => ({
      id: k.id,
      label: `AI ${idx + 1}`,
      status: k.cooldown_until && k.cooldown_until > now ? 'COOLDOWN' : k.status,
      cooldown_remaining_sec:
        k.cooldown_until && k.cooldown_until > now ? Math.ceil((k.cooldown_until - now) / 1000) : 0,
      usage_count: k.usage_count,
    })),
  };
}

/**
 * Eksekutor generik dengan rotasi Round-Robin + Auto-Failover (60s cooldown saat HTTP 429/503).
 * Diekspor agar bisa diuji lewat unit test.
 */
export async function executeWithKeyRotation<T>(
  pool: ApiKeySlot[],
  executor: (apiKey: string, slot: ApiKeySlot) => Promise<T>
): Promise<T> {
  const now = Date.now();
  const available = pool.filter(
    (k) => k.status === 'ACTIVE' && (!k.cooldown_until || k.cooldown_until <= now)
  );

  if (available.length === 0) {
    throw new Error('Semua API Key Gemini sedang dalam masa cooldown limit. Coba 1 menit lagi.');
  }

  // Load balancing berdasarkan usage_count paling sedikit
  available.sort((a, b) => a.usage_count - b.usage_count);

  let lastErr: unknown;
  for (const slot of available) {
    try {
      const result = await executor(slot.key, slot);
      slot.usage_count += 1;
      slot.last_error = undefined;
      return result;
    } catch (err: unknown) {
      lastErr = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const msg = err instanceof Error ? err.message : String(err);
      if (status === 429 || status === 503 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        slot.cooldown_until = Date.now() + 60 * 1000;
        slot.last_error = 'Rate limit (429/503) — cooldown 60s';
        continue;
      }
      throw err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Gagal memproses setelah mencoba semua API Key yang tersedia.');
}

export interface AttachedDocumentPayload {
  docType: DocType;
  mimeType: string;
  base64: string;
  fileName: string;
}

/**
 * Memproses dokumen siswa menggunakan Gemini Flash API (jika GEMINI_API_KEYS diisi)
 * atau AI Simulator deterministik (jika belum ada API Key, untuk testing UI & alur kerja).
 */
export async function analyzeStudentDocumentsWithAI(
  student: Student,
  attachments: AttachedDocumentPayload[],
  minAttendancePct = 50
): Promise<AiValidationResult> {
  const pool = initKeyPool();
  const ijazahNeeded = isIjazahRequired(student.paket);

  if (pool.length === 0 || attachments.length === 0) {
    return runAiSimulator(student, attachments, minAttendancePct);
  }

  const envModel = (process.env.GEMINI_MODEL || '').trim();
  const modelCandidates = envModel
    ? [envModel, ...AUTO_FLASH_MODELS.filter((m) => m !== envModel)]
    : AUTO_FLASH_MODELS;

  const isCombinedPdf =
    attachments.length > 0 &&
    attachments.every((a) => a.mimeType === 'application/pdf') &&
    new Set(attachments.map((a) => a.base64.slice(0, 64))).size === 1 &&
    attachments.length > 1;

  const uniqueAttachments = isCombinedPdf ? [attachments[0]] : attachments;

  const promptText = `Siswa Target BOSP:
- Nama dari Excel: ${student.nama}
- NISN dari Excel: ${student.nisn || '(kosong)'}
- Paket: Paket ${student.paket}
- Tingkat: ${student.tingkat}
- Rombel: ${student.rombel || '-'}
- Kewajiban Ijazah Sebelumnya: ${ijazahNeeded ? 'WAJIB' : 'TIDAK WAJIB (Paket A)'}
- Ambang Batas Minimal Kehadiran: ${minAttendancePct}%

${
  isCombinedPdf
    ? `Dokumen terlampir berupa 1 FILE PDF GABUNGAN (${uniqueAttachments[0].fileName}) yang berisi seluruh berkas siswa. Baca semua halaman dan identifikasikan masing-masing berkas (Form Pendaftaran, KK, Akta, Ijazah, Buku Induk, Daftar Hadir).`
    : `Dokumen terlampir: ${uniqueAttachments.map((a) => `${a.docType} (${a.fileName})`).join(', ')}.`
}

Kembalikan HANYA JSON valid dengan struktur:
{
  "kualitas_dokumen": {
    "form_pendaftaran": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "kk": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "akta": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "ijazah": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan | tidak_wajib_paket_a",
    "buku_induk": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "daftar_hadir": "jelas | kurang_jelas | tidak_terbaca | tidak_dilampirkan",
    "catatan_kualitas": "string"
  },
  "data_ekstraksi": {
    "nomor_kk": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nik_siswa": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nisn": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_form_pendaftaran": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_kk": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_akta": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_ijazah": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_buku_induk": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "tempat_lahir": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "tanggal_lahir": { "nilai": "YYYY-MM-DD|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "jenis_kelamin": { "nilai": "L|P|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nama_ibu_kandung": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "alamat_singkat": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "tanggal_daftar_form": { "nilai": "YYYY-MM-DD|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "tanda_tangan_form": true,
    "jenjang_ijazah_sebelumnya": { "nilai": "SD|MI|PAKET_A|SMP|MTS|PAKET_B|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nomor_ijazah_sebelumnya": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "nomor_induk_pkbm": { "nilai": "string|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" },
    "tanggal_masuk_pkbm": { "nilai": "YYYY-MM-DD|null", "confidence": "jelas|kurang_jelas|tidak_terbaca" }
  },
  "analisis_kehadiran": {
    "nama_ditemukan_di_absen": true,
    "periode_terbaca": "string",
    "total_pertemuan_tercatat": 12,
    "jumlah_hadir": 10,
    "jumlah_tidak_hadir": 2,
    "persentase_hadir": 83,
    "indikasi_janggal": null
  },
  "hasil_validasi_silang": {
    "is_identitas_konsisten": true,
    "is_jenjang_ijazah_sesuai": true,
    "is_tercatat_buku_induk": true,
    "is_aktif_daftar_hadir": true,
    "skor_kelayakan_otomatis": 95,
    "daftar_anomali": []
  }
}`;

  try {
    const rawJson = await executeWithKeyRotation(pool, async (apiKey) => {
      const ai = new GoogleGenAI({ apiKey });
      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [{ text: promptText }];

      for (const att of uniqueAttachments) {
        parts.push({ text: isCombinedPdf ? `[PDF GABUNGAN SEMUA BERKAS — ${att.fileName}]` : `[DOKUMEN: ${att.docType} — ${att.fileName}]` });
        parts.push({
          inlineData: {
            mimeType: att.mimeType || 'image/jpeg',
            data: att.base64,
          },
        });
      }

      let lastModelErr: unknown;
      for (const candidateModel of modelCandidates) {
        try {
          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: [{ role: 'user', parts }],
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          });
          activeResolvedModel = candidateModel;
          return response.text || '{}';
        } catch (mErr: unknown) {
          lastModelErr = mErr;
          const msg = mErr instanceof Error ? mErr.message : String(mErr);
          const status =
            typeof mErr === 'object' && mErr !== null && 'status' in mErr
              ? Number((mErr as { status?: number }).status)
              : 0;
          // Jika error karena model tidak ditemukan / deprecated, coba model Flash berikutnya otomatis
          if (status === 404 || msg.includes('NOT_FOUND') || msg.includes('not found') || msg.includes('deprecated')) {
            continue;
          }
          throw mErr;
        }
      }
      throw lastModelErr || new Error('Semua kandidat model Flash gagal diakses.');
    });

    const parsed = JSON.parse(rawJson);
    return {
      mode: 'GEMINI',
      processed_at: new Date().toISOString(),
      ...parsed,
    } as AiValidationResult;
  } catch (err) {
    console.warn('Fallback ke AI Simulator karena Gemini error:', err);
    return runAiSimulator(student, attachments, minAttendancePct);
  }
}

function runAiSimulator(
  student: Student,
  attachments: AttachedDocumentPayload[],
  minAttendancePct: number
): AiValidationResult {
  const attachedSet = new Set(attachments.map((a) => a.docType));
  const ijazahNeeded = isIjazahRequired(student.paket);

  const hasForm = attachedSet.has('FORM_PENDAFTARAN');
  const hasKK = attachedSet.has('KK');
  const hasAkta = attachedSet.has('AKTA');
  const hasIjazah = attachedSet.has('IJAZAH');
  const hasBukuInduk = attachedSet.has('BUKU_INDUK');
  const hasDaftarHadir = attachedSet.has('DAFTAR_HADIR');

  // Buat NIK valid deterministik jika belum ada, agar guardrail NIK bisa ikut teruji
  const seed = Array.from(student.nama).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const gender: 'L' | 'P' = student.jenis_kelamin || (seed % 2 === 0 ? 'L' : 'P');
  const day = (seed % 24) + 2;
  const month = (seed % 11) + 1;
  const year = student.paket === 'A' ? 2013 : student.paket === 'B' ? 2009 : 2006;
  const birthIso =
    student.tanggal_lahir ||
    `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const nikDay = gender === 'P' ? day + 40 : day;
  const generatedNik =
    student.nik ||
    `331308${String(nikDay).padStart(2, '0')}${String(month).padStart(2, '0')}${String(year).slice(2, 4)}000${(seed % 8) + 1}`;
  const generatedNoKK = student.no_kk || `331308120415000${(seed % 8) + 1}`;

  const totalPertemuan = 16;
  const hadir = hasDaftarHadir ? (seed % 5 === 0 ? 6 : 13 + (seed % 4)) : 0;
  const pct = hasDaftarHadir ? Math.round((hadir / totalPertemuan) * 100) : 0;

  const anomali: string[] = [];
  if (!hasForm) anomali.push('Formulir Pendaftaran belum diunggah.');
  if (!hasKK) anomali.push('Kartu Keluarga (KK) belum diunggah.');
  if (!hasAkta) anomali.push('Akta Kelahiran belum diunggah.');
  if (ijazahNeeded && !hasIjazah) {
    anomali.push(`Ijazah jenjang sebelumnya wajib untuk Paket ${student.paket} tetapi belum diunggah.`);
  }
  if (!hasBukuInduk) anomali.push('Buku Induk belum diunggah/ditautkan.');
  if (!hasDaftarHadir) {
    anomali.push('Daftar Hadir belum diunggah/ditautkan.');
  } else if (pct < minAttendancePct) {
    anomali.push(`Kehadiran terdeteksi ${pct}%, di bawah ambang batas minimal BOSP (${minAttendancePct}%).`);
  }

  const expectedPrevJenjang = student.paket === 'C' ? 'SMP' : student.paket === 'B' ? 'SD' : null;
  const score = Math.max(
    10,
    100 - anomali.length * 18 - (hasDaftarHadir && pct < minAttendancePct ? 15 : 0)
  );

  return {
    mode: 'SIMULATOR',
    processed_at: new Date().toISOString(),
    kualitas_dokumen: {
      form_pendaftaran: hasForm ? 'jelas' : 'tidak_dilampirkan',
      kk: hasKK ? 'jelas' : 'tidak_dilampirkan',
      akta: hasAkta ? 'jelas' : 'tidak_dilampirkan',
      ijazah: !ijazahNeeded
        ? 'tidak_wajib_paket_a'
        : hasIjazah
          ? 'jelas'
          : 'tidak_dilampirkan',
      buku_induk: hasBukuInduk ? 'jelas' : 'tidak_dilampirkan',
      daftar_hadir: hasDaftarHadir ? 'jelas' : 'tidak_dilampirkan',
      catatan_kualitas:
        anomali.length === 0
          ? 'Seluruh dokumen terbaca jelas (Mode Simulasi AI — masukkan GEMINI_API_KEYS untuk ekstraksi OCR asli).'
          : anomali.join(' '),
    },
    data_ekstraksi: {
      nomor_kk: { nilai: hasKK ? generatedNoKK : null, confidence: hasKK ? 'jelas' : 'tidak_terbaca' },
      nik_siswa: { nilai: hasKK ? generatedNik : null, confidence: hasKK ? 'jelas' : 'tidak_terbaca' },
      nisn: { nilai: student.nisn || null, confidence: student.nisn ? 'jelas' : 'kurang_jelas' },
      nama_form_pendaftaran: { nilai: hasForm ? student.nama : null, confidence: hasForm ? 'jelas' : 'tidak_terbaca' },
      nama_kk: { nilai: hasKK ? student.nama : null, confidence: hasKK ? 'jelas' : 'tidak_terbaca' },
      nama_akta: { nilai: hasAkta ? student.nama : null, confidence: hasAkta ? 'jelas' : 'tidak_terbaca' },
      nama_ijazah: { nilai: hasIjazah ? student.nama : null, confidence: hasIjazah ? 'jelas' : 'tidak_terbaca' },
      nama_buku_induk: { nilai: hasBukuInduk ? student.nama : null, confidence: hasBukuInduk ? 'jelas' : 'tidak_terbaca' },
      tempat_lahir: { nilai: hasKK || hasAkta ? student.tempat_lahir || 'KARANGANYAR' : null, confidence: 'jelas' },
      tanggal_lahir: { nilai: hasKK || hasAkta ? birthIso : null, confidence: 'jelas' },
      jenis_kelamin: { nilai: hasKK ? gender : null, confidence: 'jelas' },
      nama_ibu_kandung: { nilai: hasKK || hasAkta ? student.nama_ibu || 'SITI RAHAYU' : null, confidence: 'jelas' },
      alamat_singkat: { nilai: hasKK ? student.alamat_singkat || 'Kec. Karanganyar, Kab. Karanganyar' : null, confidence: 'jelas' },
      tanggal_daftar_form: { nilai: hasForm ? '2026-07-10' : null, confidence: 'jelas' },
      tanda_tangan_form: hasForm,
      jenjang_ijazah_sebelumnya: { nilai: hasIjazah ? expectedPrevJenjang : null, confidence: 'jelas' },
      nomor_ijazah_sebelumnya: { nilai: hasIjazah ? `DN-03/D-${expectedPrevJenjang}/2023/00${seed}` : null, confidence: 'jelas' },
      nomor_induk_pkbm: { nilai: hasBukuInduk ? `BI-2026-${String(seed).padStart(4, '0')}` : null, confidence: 'jelas' },
      tanggal_masuk_pkbm: { nilai: hasBukuInduk ? '2026-07-15' : null, confidence: 'jelas' },
    },
    analisis_kehadiran: {
      nama_ditemukan_di_absen: hasDaftarHadir,
      periode_terbaca: hasDaftarHadir ? 'Juli - Desember 2026' : '-',
      total_pertemuan_tercatat: hasDaftarHadir ? totalPertemuan : 0,
      jumlah_hadir: hadir,
      jumlah_tidak_hadir: hasDaftarHadir ? totalPertemuan - hadir : 0,
      persentase_hadir: pct,
      indikasi_janggal:
        hasDaftarHadir && pct < minAttendancePct
          ? `Kehadiran rendah (${pct}% < ${minAttendancePct}%), perlu verifikasi keaktifan siswa.`
          : null,
    },
    hasil_validasi_silang: {
      is_identitas_konsisten: hasKK && hasAkta && hasForm,
      is_jenjang_ijazah_sesuai: !ijazahNeeded || hasIjazah,
      is_tercatat_buku_induk: hasBukuInduk,
      is_aktif_daftar_hadir: hasDaftarHadir && pct >= minAttendancePct,
      skor_kelayakan_otomatis: score,
      daftar_anomali: anomali,
    },
  };
}
