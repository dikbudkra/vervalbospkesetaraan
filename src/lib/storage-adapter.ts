import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import type { DatabaseState } from '@/types/bosp';
import { hashPassword } from './auth';

const LOCAL_DATA_DIR = path.join(process.cwd(), 'local_data');
const LOCAL_DB_FILE = path.join(LOCAL_DATA_DIR, 'db.json');
const LOCAL_UPLOADS_DIR = path.join(process.cwd(), 'local_uploads');

export function isGasConfigured(): boolean {
  return Boolean(process.env.GAS_WEBAPP_URL && process.env.GAS_WEBAPP_URL.trim().startsWith('http'));
}

function createInitialSeedState(): DatabaseState {
  const now = new Date().toISOString();
  const pkbm1Id = 'pkbm-harapan-bangsa';
  const pkbm2Id = 'pkbm-tunas-mandiri';

  return {
    pkbm_accounts: [
      {
        id: pkbm1Id,
        nama_pkbm: 'PKBM Harapan Bangsa',
        username: 'PKBM Harapan Bangsa',
        npsn: 'P9980123',
        password_hash: hashPassword('P9980123'),
        display_initial_password: 'P9980123',
        must_change_password: true,
        kecamatan: 'Karanganyar',
        wa_operator: '6281234567890',
        is_locked: false,
        updated_at: now,
      },
      {
        id: pkbm2Id,
        nama_pkbm: 'PKBM Tunas Mandiri',
        username: 'PKBM Tunas Mandiri',
        npsn: 'P9980456',
        password_hash: hashPassword('P9980456'),
        display_initial_password: 'P9980456',
        must_change_password: true,
        kecamatan: 'Jaten',
        wa_operator: '6281298765432',
        is_locked: false,
        updated_at: now,
      },
    ],
    students: [
      {
        id: 'stu-001',
        pkbm_id: pkbm1Id,
        period: '2026_Tahap_1',
        paket: 'C',
        tingkat: 'Kelas 12',
        rombel: 'C-12A',
        nama: 'Budi Santoso',
        nisn: '0061234501',
        nik: '3313081505060001',
        no_kk: '3313080101100001',
        tempat_lahir: 'KARANGANYAR',
        tanggal_lahir: '2006-05-15',
        jenis_kelamin: 'L',
        nama_ibu: 'SITI AMINAH',
        alamat_singkat: 'Desa Bejen, Kec. Karanganyar',
        bosp_status: 'READY_TO_VERIFY',
        attendance_pct: 88,
        substitute_docs: {},
        ai_result: null,
        anomaly_flags: [],
        verifier_notes: '',
        updated_at: now,
      },
      {
        id: 'stu-002',
        pkbm_id: pkbm1Id,
        period: '2026_Tahap_1',
        paket: 'B',
        tingkat: 'Kelas 9',
        rombel: 'B-9A',
        nama: 'Dewi Lestari',
        nisn: '0095544332',
        nik: '3313085208090002',
        no_kk: '3313080203120004',
        tempat_lahir: 'KARANGANYAR',
        tanggal_lahir: '2009-08-12',
        jenis_kelamin: 'P',
        nama_ibu: 'SRI WAHYUNI',
        alamat_singkat: 'Kel. Cangakan, Kec. Karanganyar',
        bosp_status: 'READY_TO_VERIFY',
        attendance_pct: 35,
        substitute_docs: {},
        ai_result: null,
        anomaly_flags: ['Kehadiran terdeteksi 35%, di bawah ambang batas minimal BOSP (50%).'],
        verifier_notes: '',
        updated_at: now,
      },
      {
        id: 'stu-003',
        pkbm_id: pkbm1Id,
        period: '2026_Tahap_1',
        paket: 'A',
        tingkat: 'Kelas 6',
        rombel: 'A-6A',
        nama: 'Ahmad Fauzi',
        nisn: '0139988771',
        nik: '',
        no_kk: '',
        tempat_lahir: '',
        tanggal_lahir: '',
        jenis_kelamin: '',
        nama_ibu: '',
        alamat_singkat: '',
        bosp_status: 'DRAFT',
        attendance_pct: null,
        substitute_docs: {},
        ai_result: null,
        anomaly_flags: [],
        verifier_notes: '',
        updated_at: now,
      },
      {
        id: 'stu-004',
        pkbm_id: pkbm2Id,
        period: '2026_Tahap_1',
        paket: 'C',
        tingkat: 'Kelas 12',
        rombel: 'C-12B',
        nama: 'Budi Santoso',
        nisn: '0061234501',
        nik: '3313081505060001',
        no_kk: '3313080101100001',
        tempat_lahir: 'KARANGANYAR',
        tanggal_lahir: '2006-05-15',
        jenis_kelamin: 'L',
        nama_ibu: 'SITI AMINAH',
        alamat_singkat: 'Desa Jaten, Kec. Jaten',
        bosp_status: 'READY_TO_VERIFY',
        attendance_pct: 75,
        substitute_docs: {},
        ai_result: null,
        anomaly_flags: ['Terindikasi NIK & NISN sama dengan siswa di PKBM lain (Cek Radar Anomali).'],
        verifier_notes: '',
        updated_at: now,
      },
    ],
    student_documents: [],
    collective_documents: [],
    revision_batches: [],
    verification_logs: [],
    app_settings: {
      min_attendance_pct: 50,
      active_period: process.env.ACTIVE_PERIOD || '2026_Tahap_1',
      available_periods: ['2026_Tahap_1', '2026_Tahap_2', '2027_Tahap_1'],
    },
  };
}

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'object') return val as T;
  try {
    return JSON.parse(String(val)) as T;
  } catch {
    return fallback;
  }
}

/**
 * Google Sheets sering mengubah string `YYYY-MM-DD` menjadi objek Date ISO UTC
 * (misal `2009-08-12` menjadi `2009-08-11T17:00:00.000Z` di zona WIB).
 * Fungsi ini menormalkannya kembali ke `YYYY-MM-DD` (Asia/Jakarta).
 */
export function normalizeDateOnly(val: unknown): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const dt = new Date(raw);
    if (!Number.isNaN(dt.getTime())) {
      const jakarta = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
      return jakarta.toISOString().slice(0, 10);
    }
  }
  return raw;
}

async function callGas(payload: Record<string, unknown>) {
  const url = process.env.GAS_WEBAPP_URL!;
  const secret = process.env.GAS_SECRET_KEY || 'bosp-kesetaraan-secret-2026';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, secret }),
    cache: 'no-store',
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'GAS request gagal');
  }
  return json;
}

export async function readDatabase(): Promise<DatabaseState> {
  if (isGasConfigured()) {
    const res = await callGas({ action: 'getState' });
    const raw = res.data || {};
    const settingsRows = (raw.Pengaturan_Aplikasi || []) as Array<{ kunci: string; nilai: string }>;
    const settingsMap = new Map(settingsRows.map((r) => [String(r.kunci), String(r.nilai)]));
    const activePeriod = settingsMap.get('active_period') || process.env.ACTIVE_PERIOD || '2026_Tahap_1';
    const availablePeriods = parseJsonSafe<string[]>(
      settingsMap.get('available_periods'),
      [activePeriod, '2026_Tahap_2', '2027_Tahap_1']
    );

    const state: DatabaseState = {
      pkbm_accounts: (raw.Akun_PKBM || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        nama_pkbm: String(r.nama_pkbm),
        username: String(r.username),
        npsn: String(r.npsn),
        password_hash: String(r.hash_password || ''),
        display_initial_password: String(r.password_awal_tampil || ''),
        must_change_password: r.wajib_ganti_password === true || String(r.wajib_ganti_password) === 'true',
        kecamatan: String(r.kecamatan || ''),
        wa_operator: String(r.wa_operator || ''),
        is_locked: r.dikunci === true || String(r.dikunci) === 'true',
        updated_at: String(r.diperbarui_pada || ''),
      })),
      students: (raw.Data_Siswa || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        pkbm_id: String(r.id_pkbm),
        period: String(r.periode || activePeriod),
        paket: (String(r.paket || 'C').toUpperCase() as 'A' | 'B' | 'C'),
        tingkat: String(r.tingkat || ''),
        rombel: String(r.rombel || ''),
        nama: String(r.nama || ''),
        nisn: String(r.nisn || ''),
        nik: String(r.nik || ''),
        no_kk: String(r.no_kk || ''),
        tempat_lahir: String(r.tempat_lahir || ''),
        tanggal_lahir: normalizeDateOnly(r.tanggal_lahir),
        jenis_kelamin: (String(r.jenis_kelamin || '') as 'L' | 'P' | ''),
        nama_ibu: String(r.nama_ibu || ''),
        alamat_singkat: String(r.alamat_singkat || ''),
        bosp_status: (String(r.status_bosp || 'DRAFT') as DatabaseState['students'][number]['bosp_status']),
        attendance_pct:
          r.persentase_hadir === '' || r.persentase_hadir === null || r.persentase_hadir === undefined
            ? null
            : Number(r.persentase_hadir),
        substitute_docs: parseJsonSafe(r.dokumen_pengganti_json, {}),
        ai_result: parseJsonSafe(r.hasil_ai_json, null),
        anomaly_flags: parseJsonSafe(r.bendera_anomali_json, []),
        verifier_notes: String(r.catatan_verifikator || ''),
        updated_at: String(r.diperbarui_pada || ''),
      })),
      student_documents: (raw.Berkas_Siswa || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        student_id: String(r.id_siswa),
        pkbm_id: String(r.id_pkbm),
        doc_type: String(r.jenis_berkas) as DatabaseState['student_documents'][number]['doc_type'],
        upload_mode: (String(r.mode_unggah || 'PER_SISWA') as 'PER_SISWA' | 'KOLEKTIF'),
        file_name: String(r.nama_file || ''),
        mime_type: String(r.tipe_mime || 'image/jpeg'),
        file_hash: String(r.hash_file || ''),
        gdrive_file_id: String(r.id_file_drive || ''),
        verification_status: (String(r.status_verifikasi || 'PENDING') as 'PENDING' | 'VALID' | 'REJECTED'),
        rejection_reason: String(r.alasan_tolak || ''),
        substitute_label: String(r.label_pengganti || ''),
        updated_at: String(r.diperbarui_pada || ''),
      })),
      collective_documents: (raw.Berkas_Kolektif || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        pkbm_id: String(r.id_pkbm),
        period: String(r.periode || activePeriod),
        paket: (String(r.paket || 'SEMUA') as 'A' | 'B' | 'C' | 'SEMUA'),
        tingkat: String(r.tingkat || 'SEMUA'),
        rombel: String(r.rombel || ''),
        doc_type: String(r.jenis_berkas) as 'BUKU_INDUK' | 'DAFTAR_HADIR',
        periode_absen: String(r.periode_absen || ''),
        file_name: String(r.nama_file || ''),
        mime_type: String(r.tipe_mime || 'application/pdf'),
        file_hash: String(r.hash_file || ''),
        gdrive_file_id: String(r.id_file_drive || ''),
        ai_page_index: parseJsonSafe(r.indeks_halaman_ai_json, {}),
        updated_at: String(r.diperbarui_pada || ''),
      })),
      revision_batches: (raw.Batch_Revisi || []).map((r: Record<string, unknown>) => ({
        token: String(r.token),
        pkbm_id: String(r.id_pkbm),
        created_by: String(r.dibuat_oleh || ''),
        created_at: String(r.dibuat_pada || ''),
        expires_at: String(r.berlaku_hingga || ''),
        status: (String(r.status || 'OPEN') as 'OPEN' | 'SUBMITTED' | 'CLOSED'),
        student_ids: parseJsonSafe(r.daftar_id_siswa_json, []),
      })),
      verification_logs: (raw.Log_Verifikasi || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        student_id: String(r.id_siswa),
        pkbm_id: String(r.id_pkbm),
        verifier_username: String(r.verifikator || ''),
        prev_status: String(r.status_sebelumnya || ''),
        new_status: String(r.status_baru || ''),
        notes: String(r.catatan || ''),
        created_at: String(r.dibuat_pada || ''),
      })),
      app_settings: {
        min_attendance_pct: Number(settingsMap.get('min_attendance_pct') || 50),
        active_period: activePeriod,
        available_periods: availablePeriods,
      },
    };
    return state;
  }

  // Fallback Local JSON Adapter
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  try {
    const text = await fs.readFile(LOCAL_DB_FILE, 'utf8');
    return JSON.parse(text) as DatabaseState;
  } catch {
    const seed = createInitialSeedState();
    await fs.writeFile(LOCAL_DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

export async function writeDatabase(state: DatabaseState): Promise<void> {
  if (isGasConfigured()) {
    await callGas({
      action: 'saveState',
      data: {
        Akun_PKBM: state.pkbm_accounts.map((a) => ({
          id: a.id,
          nama_pkbm: a.nama_pkbm,
          username: a.username,
          npsn: a.npsn,
          hash_password: a.password_hash,
          password_awal_tampil: a.display_initial_password,
          wajib_ganti_password: a.must_change_password,
          kecamatan: a.kecamatan,
          wa_operator: a.wa_operator,
          dikunci: a.is_locked,
          diperbarui_pada: a.updated_at,
        })),
        Data_Siswa: state.students.map((s) => ({
          id: s.id,
          id_pkbm: s.pkbm_id,
          periode: s.period,
          paket: s.paket,
          tingkat: s.tingkat,
          rombel: s.rombel,
          nama: s.nama,
          nisn: s.nisn,
          nik: s.nik,
          no_kk: s.no_kk,
          tempat_lahir: s.tempat_lahir,
          tanggal_lahir: s.tanggal_lahir,
          jenis_kelamin: s.jenis_kelamin,
          nama_ibu: s.nama_ibu,
          alamat_singkat: s.alamat_singkat,
          status_bosp: s.bosp_status,
          persentase_hadir: s.attendance_pct === null ? '' : s.attendance_pct,
          dokumen_pengganti_json: JSON.stringify(s.substitute_docs || {}),
          hasil_ai_json: s.ai_result ? JSON.stringify(s.ai_result) : '',
          bendera_anomali_json: JSON.stringify(s.anomaly_flags || []),
          catatan_verifikator: s.verifier_notes,
          diperbarui_pada: s.updated_at,
        })),
        Berkas_Siswa: state.student_documents.map((d) => ({
          id: d.id,
          id_siswa: d.student_id,
          id_pkbm: d.pkbm_id,
          jenis_berkas: d.doc_type,
          mode_unggah: d.upload_mode,
          nama_file: d.file_name,
          tipe_mime: d.mime_type,
          hash_file: d.file_hash,
          id_file_drive: d.gdrive_file_id,
          status_verifikasi: d.verification_status,
          alasan_tolak: d.rejection_reason,
          label_pengganti: d.substitute_label,
          diperbarui_pada: d.updated_at,
        })),
        Berkas_Kolektif: state.collective_documents.map((c) => ({
          id: c.id,
          id_pkbm: c.pkbm_id,
          periode: c.period,
          paket: c.paket,
          tingkat: c.tingkat,
          rombel: c.rombel,
          jenis_berkas: c.doc_type,
          periode_absen: c.periode_absen,
          nama_file: c.file_name,
          tipe_mime: c.mime_type,
          hash_file: c.file_hash,
          id_file_drive: c.gdrive_file_id,
          indeks_halaman_ai_json: JSON.stringify(c.ai_page_index || {}),
          diperbarui_pada: c.updated_at,
        })),
        Batch_Revisi: state.revision_batches.map((b) => ({
          token: b.token,
          id_pkbm: b.pkbm_id,
          dibuat_oleh: b.created_by,
          dibuat_pada: b.created_at,
          berlaku_hingga: b.expires_at,
          status: b.status,
          daftar_id_siswa_json: JSON.stringify(b.student_ids || []),
        })),
        Log_Verifikasi: state.verification_logs.map((l) => ({
          id: l.id,
          id_siswa: l.student_id,
          id_pkbm: l.pkbm_id,
          verifikator: l.verifier_username,
          status_sebelumnya: l.prev_status,
          status_baru: l.new_status,
          catatan: l.notes,
          dibuat_pada: l.created_at,
        })),
        Pengaturan_Aplikasi: [
          { kunci: 'min_attendance_pct', nilai: String(state.app_settings.min_attendance_pct) },
          { kunci: 'active_period', nilai: state.app_settings.active_period },
          { kunci: 'available_periods', nilai: JSON.stringify(state.app_settings.available_periods) },
        ],
      },
    });
    return;
  }

  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export async function saveUploadedFile(params: {
  folderParts: string[];
  fileName: string;
  mimeType: string;
  base64: string;
  replaceFileId?: string;
}): Promise<{ fileId: string; fileHash: string }> {
  const buffer = Buffer.from(params.base64, 'base64');
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  if (isGasConfigured()) {
    const res = await callGas({
      action: 'uploadFile',
      folderParts: params.folderParts,
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64: params.base64,
      replaceFileId: params.replaceFileId || '',
    });
    return { fileId: String(res.fileId), fileHash };
  }

  // Fallback Local Uploads (meniru struktur folder rapi seperti di Google Drive)
  const safeParts = params.folderParts.map((p) => p.replace(/[^a-zA-Z0-9._-]/g, '_'));
  const targetDir = path.join(LOCAL_UPLOADS_DIR, ...safeParts);
  await fs.mkdir(targetDir, { recursive: true });

  const id = `loc_${crypto.randomUUID().slice(0, 10)}`;
  const metaPath = path.join(LOCAL_UPLOADS_DIR, `${id}.meta.json`);
  const safeFileName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const dataPath = path.join(targetDir, `${id}_${safeFileName}`);

  // Hapus file lama jika revisi
  if (params.replaceFileId && params.replaceFileId.startsWith('loc_')) {
    try {
      const oldMetaText = await fs.readFile(path.join(LOCAL_UPLOADS_DIR, `${params.replaceFileId}.meta.json`), 'utf8');
      const oldMeta = JSON.parse(oldMetaText) as { dataPath: string };
      await fs.unlink(oldMeta.dataPath).catch(() => {});
      await fs.unlink(path.join(LOCAL_UPLOADS_DIR, `${params.replaceFileId}.meta.json`)).catch(() => {});
    } catch {
      // Abaikan jika file lama tidak ada
    }
  }

  await fs.writeFile(dataPath, buffer);
  await fs.writeFile(
    metaPath,
    JSON.stringify({ fileId: id, fileName: params.fileName, mimeType: params.mimeType, dataPath }),
    'utf8'
  );

  return { fileId: id, fileHash };
}

export async function loadUploadedFile(
  fileId: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  if (isGasConfigured() && !fileId.startsWith('loc_')) {
    try {
      const res = await callGas({ action: 'getFileBase64', fileId });
      return {
        buffer: Buffer.from(String(res.base64), 'base64'),
        mimeType: String(res.mimeType || 'application/octet-stream'),
        fileName: String(res.fileName || 'dokumen'),
      };
    } catch {
      return null;
    }
  }

  try {
    const metaText = await fs.readFile(path.join(LOCAL_UPLOADS_DIR, `${fileId}.meta.json`), 'utf8');
    const meta = JSON.parse(metaText) as { dataPath: string; mimeType: string; fileName: string };
    const buffer = await fs.readFile(meta.dataPath);
    return { buffer, mimeType: meta.mimeType, fileName: meta.fileName };
  } catch {
    return null;
  }
}
