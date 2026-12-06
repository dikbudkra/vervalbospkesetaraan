import assert from 'node:assert/strict';
import {
  computeGlobalAnomalies,
  isIjazahRequired,
  smartMatchFilename,
  validateNikWithBirthDate,
} from '../validators';
import { executeWithKeyRotation, type ApiKeySlot } from '../gemini-rotator';
import { normalizeDateOnly } from '../storage-adapter';
import type { PkbmAccount, Student, StudentDocument } from '../../types/bosp';

async function runTests() {
  console.log('=== Menjalankan Unit Test Verval BOSP Kesetaraan ===');

  // 1. Guardrail NIK Laki-laki & Perempuan (+40)
  const maleOk = validateNikWithBirthDate('3313081505060001', '2006-05-15', 'L');
  assert.equal(maleOk.valid, true, 'NIK laki-laki valid harus lolos');

  const femaleOk = validateNikWithBirthDate('3313085208090002', '2009-08-12', 'P');
  assert.equal(femaleOk.valid, true, 'NIK perempuan (+40 tanggal lahir) harus lolos');

  const mismatchNik = validateNikWithBirthDate('3313081505060001', '2006-05-16', 'L');
  assert.equal(mismatchNik.valid, false, 'NIK tidak cocok tanggal lahir harus ditolak');

  const shortNik = validateNikWithBirthDate('33130815', '2006-05-15', 'L');
  assert.equal(shortNik.valid, false, 'NIK kurang dari 16 digit harus ditolak');
  console.log('✓ 1. Guardrail Validasi 16 Digit NIK lolos');

  // 2. Pengecualian Ijazah Paket A
  assert.equal(isIjazahRequired('A'), false, 'Paket A tidak wajib Ijazah');
  assert.equal(isIjazahRequired('B'), true, 'Paket B wajib Ijazah');
  assert.equal(isIjazahRequired('C'), true, 'Paket C wajib Ijazah');
  console.log('✓ 2. Aturan Pengecualian Ijazah Paket A lolos');

  // 3. Auto-Matching Bulk Drag & Drop (NISN & Nama)
  const mockStudents: Student[] = [
    {
      id: 's1',
      pkbm_id: 'p1',
      period: '2026_Tahap_1',
      paket: 'C',
      tingkat: 'Kelas 12',
      rombel: 'C-12A',
      nama: 'Budi Santoso',
      nisn: '0061234501',
      nik: '3313081505060001',
      no_kk: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      jenis_kelamin: 'L',
      nama_ibu: '',
      alamat_singkat: '',
      bosp_status: 'READY_TO_VERIFY',
      attendance_pct: 80,
      substitute_docs: {},
      ai_result: null,
      anomaly_flags: [],
      verifier_notes: '',
      updated_at: '',
    },
    {
      id: 's2',
      pkbm_id: 'p2',
      period: '2026_Tahap_1',
      paket: 'C',
      tingkat: 'Kelas 12',
      rombel: 'C-12B',
      nama: 'Budi Santoso',
      nisn: '0061234501',
      nik: '3313081505060001',
      no_kk: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      jenis_kelamin: 'L',
      nama_ibu: '',
      alamat_singkat: '',
      bosp_status: 'READY_TO_VERIFY',
      attendance_pct: 70,
      substitute_docs: {},
      ai_result: null,
      anomaly_flags: [],
      verifier_notes: '',
      updated_at: '',
    },
  ];

  const byNisn = smartMatchFilename('0061234501_KK.jpg', [mockStudents[0]]);
  assert.equal(byNisn.studentId, 's1');
  assert.equal(byNisn.matchedBy, 'NISN');

  const byName = smartMatchFilename('Budi_Santoso_Ijazah.pdf', [mockStudents[0]]);
  assert.equal(byName.studentId, 's1');
  assert.equal(byName.matchedBy, 'NAMA');

  const unmatched = smartMatchFilename('IMG_20261205_001.jpg', [mockStudents[0]]);
  assert.equal(unmatched.studentId, null);
  console.log('✓ 3. Smart Auto-Matching Nama File (NISN & Nama) lolos');

  // 4. Radar Anomali Global Lintas PKBM (NIK Ganda + File Hash Identik)
  const mockPkbms: PkbmAccount[] = [
    {
      id: 'p1',
      nama_pkbm: 'PKBM A',
      username: 'PKBM A',
      npsn: 'P111',
      password_hash: '',
      display_initial_password: '',
      must_change_password: false,
      kecamatan: '',
      nama_operator: '',
      wa_operator: '',
      is_locked: false,
      updated_at: '',
    },
    {
      id: 'p2',
      nama_pkbm: 'PKBM B',
      username: 'PKBM B',
      npsn: 'P222',
      password_hash: '',
      display_initial_password: '',
      must_change_password: false,
      kecamatan: '',
      nama_operator: '',
      wa_operator: '',
      is_locked: false,
      updated_at: '',
    },
  ];
  const mockDocs: StudentDocument[] = [
    {
      id: 'd1',
      student_id: 's1',
      pkbm_id: 'p1',
      doc_type: 'KK',
      upload_mode: 'PER_SISWA',
      file_name: '02_KK.jpg',
      mime_type: 'image/jpeg',
      file_hash: 'samehash1234567890abcdef',
      gdrive_file_id: 'f1',
      verification_status: 'PENDING',
      rejection_reason: '',
      substitute_label: '',
      updated_at: '',
    },
    {
      id: 'd2',
      student_id: 's2',
      pkbm_id: 'p2',
      doc_type: 'KK',
      upload_mode: 'PER_SISWA',
      file_name: '02_KK.jpg',
      mime_type: 'image/jpeg',
      file_hash: 'samehash1234567890abcdef',
      gdrive_file_id: 'f2',
      verification_status: 'PENDING',
      rejection_reason: '',
      substitute_label: '',
      updated_at: '',
    },
  ];

  const anomalies = computeGlobalAnomalies(mockStudents, mockDocs, mockPkbms);
  assert.ok(anomalies.some((a) => a.type === 'DUPLICATE_NIK' && a.crossPkbm), 'Harus mendeteksi NIK ganda lintas PKBM');
  assert.ok(anomalies.some((a) => a.type === 'DUPLICATE_FILE_HASH' && a.crossPkbm), 'Harus mendeteksi File Hash identik lintas PKBM');
  console.log('✓ 4. Radar Anomali Global (Lintas PKBM) lolos');

  // 5. Rotasi Multi-API Key Gemini saat HTTP 429 Failover
  const pool: ApiKeySlot[] = [
    { id: 'key_1', key: 'KEY_A', status: 'ACTIVE', cooldown_until: null, usage_count: 0 },
    { id: 'key_2', key: 'KEY_B', status: 'ACTIVE', cooldown_until: null, usage_count: 0 },
  ];

  const res = await executeWithKeyRotation(pool, async (key) => {
    if (key === 'KEY_A') {
      const err = Object.assign(new Error('429 Too Many Requests'), { status: 429 });
      throw err;
    }
    return `SUCCESS_WITH_${key}`;
  });

  assert.equal(res, 'SUCCESS_WITH_KEY_B');
  assert.ok(pool[0].cooldown_until && pool[0].cooldown_until > Date.now(), 'Key 1 harus masuk cooldown 60 detik');
  assert.equal(pool[1].usage_count, 1, 'Usage count Key 2 harus bertambah 1');
  console.log('✓ 5. Rotasi Multi-API Key Gemini + Cooldown Failover lolos');

  // 6. Normalisasi tanggal dari Google Sheets UTC ISO ke YYYY-MM-DD (WIB)
  assert.equal(normalizeDateOnly('2009-08-11T17:00:00.000Z'), '2009-08-12');
  assert.equal(normalizeDateOnly('2006-05-15'), '2006-05-15');
  console.log('✓ 6. Normalisasi Tanggal Google Sheets (WIB) lolos');

  console.log('=== SEMUA UNIT TEST BERHASIL (6/6) ===');
}

runTests().catch((err) => {
  console.error('Unit test gagal:', err);
  process.exit(1);
});
