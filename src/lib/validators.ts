import type {
  CollectiveDocument,
  DocType,
  PaketType,
  PkbmAccount,
  Student,
  StudentDocument,
} from '@/types/bosp';

export function validateNikWithBirthDate(
  nik: string,
  birthDateIso: string,
  gender: 'L' | 'P'
): { valid: boolean; reason?: string } {
  const cleanNik = (nik || '').trim();
  if (!/^\d{16}$/.test(cleanNik)) {
    return { valid: false, reason: 'NIK tidak berjumlah 16 digit angka.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso || '')) {
    return { valid: false, reason: 'Format tanggal lahir tidak valid (harus YYYY-MM-DD).' };
  }

  let nikDay = parseInt(cleanNik.substring(6, 8), 10);
  const nikMonth = parseInt(cleanNik.substring(8, 10), 10);
  const nikYearShort = cleanNik.substring(10, 12);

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
      reason: `Tanggal lahir di NIK (${String(nikDay).padStart(2, '0')}-${String(nikMonth).padStart(2, '0')}-${nikYearShort}) tidak cocok dengan Tanggal Lahir (${day}-${month}-${expectedYearShort}).`,
    };
  }

  return { valid: true };
}

export function isIjazahRequired(paket: PaketType): boolean {
  return paket === 'B' || paket === 'C';
}

export function getRequiredDocTypesForPaket(paket: PaketType): DocType[] {
  if (paket === 'A') {
    return ['FORM_PENDAFTARAN', 'KK', 'AKTA', 'BUKU_INDUK', 'DAFTAR_HADIR'];
  }
  return ['FORM_PENDAFTARAN', 'KK', 'AKTA', 'IJAZAH', 'BUKU_INDUK', 'DAFTAR_HADIR'];
}

export function normalizeText(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FileMatchResult {
  studentId: string | null;
  studentName: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'NONE';
  matchedBy: 'NISN' | 'NAMA' | 'NONE';
}

/**
 * Mencocokkan nama file (misal `0081234567_KK.jpg` atau `Budi_Santoso_Akta.pdf`)
 * ke daftar siswa dari Excel minimalis (`Nama`, `NISN`).
 */
export function smartMatchFilename(filename: string, students: Student[]): FileMatchResult {
  const base = filename.replace(/\.[^.]+$/, '');
  const digits = base.match(/\d{8,16}/g) || [];

  // 1. Cek kecocokan exact NISN atau NIK di nama file
  for (const num of digits) {
    const byNisn = students.find((s) => s.nisn && s.nisn.trim() === num);
    if (byNisn) {
      return { studentId: byNisn.id, studentName: byNisn.nama, confidence: 'HIGH', matchedBy: 'NISN' };
    }
    const byNik = students.find((s) => s.nik && s.nik.trim() === num);
    if (byNik) {
      return { studentId: byNik.id, studentName: byNik.nama, confidence: 'HIGH', matchedBy: 'NISN' };
    }
  }

  // 2. Cek kecocokan Nama Siswa (token overlap)
  const cleanFile = normalizeText(
    base.replace(/\b(kk|akta|akte|ijazah|ijasah|form|pendaftaran|buku|induk|daftar|hadir|absen|presensi|paket|kelas|tingkat)\b/gi, ' ')
  );
  if (!cleanFile) {
    return { studentId: null, studentName: null, confidence: 'NONE', matchedBy: 'NONE' };
  }

  const fileTokens = cleanFile.split(' ').filter((t) => t.length >= 2);
  let bestStudent: Student | null = null;
  let bestScore = 0;

  for (const s of students) {
    const cleanName = normalizeText(s.nama);
    if (!cleanName) continue;
    if (cleanFile.includes(cleanName) || cleanName.includes(cleanFile)) {
      return { studentId: s.id, studentName: s.nama, confidence: 'HIGH', matchedBy: 'NAMA' };
    }
    const nameTokens = cleanName.split(' ').filter((t) => t.length >= 2);
    if (nameTokens.length === 0) continue;
    let matches = 0;
    for (const nt of nameTokens) {
      if (fileTokens.includes(nt)) matches += 1;
    }
    const score = matches / Math.max(nameTokens.length, 1);
    if (score > bestScore && matches >= 1) {
      bestScore = score;
      bestStudent = s;
    }
  }

  if (bestStudent && bestScore >= 0.5) {
    return {
      studentId: bestStudent.id,
      studentName: bestStudent.nama,
      confidence: bestScore >= 0.8 ? 'HIGH' : 'MEDIUM',
      matchedBy: 'NAMA',
    };
  }

  return { studentId: null, studentName: null, confidence: 'NONE', matchedBy: 'NONE' };
}

export interface GlobalAnomalyItem {
  id: string;
  type: 'DUPLICATE_NIK' | 'DUPLICATE_NISN' | 'DUPLICATE_FILE_HASH';
  severity: 'CRITICAL' | 'WARNING';
  value: string;
  crossPkbm: boolean;
  entries: Array<{
    studentId: string;
    studentName: string;
    pkbmId: string;
    pkbmName: string;
    paket: PaketType;
    tingkat: string;
    docType?: DocType;
  }>;
}

/**
 * Radar Anomali Global (Lintas PKBM & Internal PKBM):
 * Mendeteksi NIK Ganda, NISN Ganda, dan File Hash Identik (SHA-256).
 */
export function computeGlobalAnomalies(
  students: Student[],
  documents: StudentDocument[],
  pkbms: PkbmAccount[]
): GlobalAnomalyItem[] {
  const pkbmMap = new Map(pkbms.map((p) => [p.id, p.nama_pkbm]));
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const anomalies: GlobalAnomalyItem[] = [];

  // 1. NIK Ganda
  const nikGroups = new Map<string, Student[]>();
  for (const s of students) {
    const nik = (s.nik || '').trim();
    if (nik.length === 16) {
      const arr = nikGroups.get(nik) || [];
      arr.push(s);
      nikGroups.set(nik, arr);
    }
  }
  for (const [nik, group] of nikGroups.entries()) {
    if (group.length > 1) {
      const distinctPkbms = new Set(group.map((g) => g.pkbm_id));
      anomalies.push({
        id: `nik-${nik}`,
        type: 'DUPLICATE_NIK',
        severity: distinctPkbms.size > 1 ? 'CRITICAL' : 'WARNING',
        value: nik,
        crossPkbm: distinctPkbms.size > 1,
        entries: group.map((g) => ({
          studentId: g.id,
          studentName: g.nama,
          pkbmId: g.pkbm_id,
          pkbmName: pkbmMap.get(g.pkbm_id) || g.pkbm_id,
          paket: g.paket,
          tingkat: g.tingkat,
        })),
      });
    }
  }

  // 2. NISN Ganda
  const nisnGroups = new Map<string, Student[]>();
  for (const s of students) {
    const nisn = (s.nisn || '').trim();
    if (nisn.length >= 8) {
      const arr = nisnGroups.get(nisn) || [];
      arr.push(s);
      nisnGroups.set(nisn, arr);
    }
  }
  for (const [nisn, group] of nisnGroups.entries()) {
    if (group.length > 1) {
      const distinctPkbms = new Set(group.map((g) => g.pkbm_id));
      anomalies.push({
        id: `nisn-${nisn}`,
        type: 'DUPLICATE_NISN',
        severity: distinctPkbms.size > 1 ? 'CRITICAL' : 'WARNING',
        value: nisn,
        crossPkbm: distinctPkbms.size > 1,
        entries: group.map((g) => ({
          studentId: g.id,
          studentName: g.nama,
          pkbmId: g.pkbm_id,
          pkbmName: pkbmMap.get(g.pkbm_id) || g.pkbm_id,
          paket: g.paket,
          tingkat: g.tingkat,
        })),
      });
    }
  }

  // 3. File Hash Identik dipakai oleh >= 2 siswa berbeda (khusus dokumen individual)
  const hashGroups = new Map<string, StudentDocument[]>();
  for (const doc of documents) {
    if (doc.upload_mode === 'KOLEKTIF') continue;
    const h = (doc.file_hash || '').trim();
    if (!h) continue;
    const arr = hashGroups.get(h) || [];
    arr.push(doc);
    hashGroups.set(h, arr);
  }
  for (const [hash, group] of hashGroups.entries()) {
    const distinctStudents = new Set(group.map((d) => d.student_id));
    if (distinctStudents.size > 1) {
      const distinctPkbms = new Set(group.map((d) => d.pkbm_id));
      anomalies.push({
        id: `hash-${hash.slice(0, 12)}`,
        type: 'DUPLICATE_FILE_HASH',
        severity: 'CRITICAL',
        value: hash.slice(0, 16) + '…',
        crossPkbm: distinctPkbms.size > 1,
        entries: group.map((d) => {
          const st = studentMap.get(d.student_id);
          return {
            studentId: d.student_id,
            studentName: st?.nama || d.student_id,
            pkbmId: d.pkbm_id,
            pkbmName: pkbmMap.get(d.pkbm_id) || d.pkbm_id,
            paket: st?.paket || 'C',
            tingkat: st?.tingkat || '-',
            docType: d.doc_type,
          };
        }),
      });
    }
  }

  // Urutkan: lintas PKBM & CRITICAL paling atas
  anomalies.sort((a, b) => {
    if (a.crossPkbm !== b.crossPkbm) return a.crossPkbm ? -1 : 1;
    if (a.severity !== b.severity) return a.severity === 'CRITICAL' ? -1 : 1;
    return 0;
  });

  return anomalies;
}

/**
 * Mencari dokumen kolektif (Buku Induk / Daftar Hadir) yang cocok untuk seorang siswa.
 */
export function findCollectiveDocForStudent(
  student: Student,
  docType: 'BUKU_INDUK' | 'DAFTAR_HADIR',
  collectiveDocs: CollectiveDocument[]
): CollectiveDocument | undefined {
  return collectiveDocs.find((cd) => {
    if (cd.pkbm_id !== student.pkbm_id || cd.doc_type !== docType) return false;
    if (cd.period && student.period && cd.period !== student.period) return false;
    const paketMatch = cd.paket === 'SEMUA' || cd.paket === student.paket;
    const tingkatMatch =
      cd.tingkat === 'SEMUA' || normalizeText(cd.tingkat) === normalizeText(student.tingkat);
    const rombelMatch =
      !cd.rombel || cd.rombel === 'SEMUA' || normalizeText(cd.rombel) === normalizeText(student.rombel);
    return paketMatch && tingkatMatch && rombelMatch;
  });
}
