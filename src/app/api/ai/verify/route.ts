import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import {
  analyzeStudentDocumentsWithAI,
  getKeyPoolSummary,
  type AttachedDocumentPayload,
} from '@/lib/gemini-rotator';
import { loadUploadedFile, readDatabase, writeDatabase } from '@/lib/storage-adapter';
import {
  findCollectiveDocForStudent,
  isIjazahRequired,
  validateNikWithBirthDate,
} from '@/lib/validators';

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    pkbmId?: string;
    studentIds?: string[];
    onlyUnprocessed?: boolean;
  };

  const db = await readDatabase();
  const pkbmId = session.role === 'PKBM' ? session.pkbmId : body.pkbmId;
  const activePeriod = db.app_settings.active_period;
  const minAttendance = db.app_settings.min_attendance_pct || 50;

  let targetStudents = db.students.filter((s) => {
    if (s.period !== activePeriod) return false;
    if (pkbmId && s.pkbm_id !== pkbmId) return false;
    if (body.studentIds && body.studentIds.length > 0 && !body.studentIds.includes(s.id)) return false;
    return true;
  });

  // Mode inkremental: hanya proses siswa yang belum ada hasil AI atau belum berstatus VALID_BOSP
  if (body.onlyUnprocessed) {
    targetStudents = targetStudents.filter((s) => !s.ai_result || s.bosp_status === 'DRAFT');
  }

  let processedCount = 0;
  const now = new Date().toISOString();

  for (const student of targetStudents) {
    const individualDocs = db.student_documents.filter((d) => d.student_id === student.id);
    const attachments: AttachedDocumentPayload[] = [];
    const loadedFileCache = new Map<string, { mimeType: string; base64: string; fileName: string }>();

    for (const doc of individualDocs) {
      if (!doc.gdrive_file_id) continue;
      let loadedData = loadedFileCache.get(doc.gdrive_file_id);
      if (!loadedData) {
        const loaded = await loadUploadedFile(doc.gdrive_file_id);
        if (loaded) {
          loadedData = {
            mimeType: loaded.mimeType,
            base64: loaded.buffer.toString('base64'),
            fileName: loaded.fileName,
          };
          loadedFileCache.set(doc.gdrive_file_id, loadedData);
        }
      }
      if (loadedData) {
        attachments.push({
          docType: doc.doc_type,
          ...loadedData,
        });
      }
    }

    // Tambahkan dokumen kolektif (Buku Induk / Daftar Hadir) jika belum ada versi individual
    for (const colType of ['BUKU_INDUK', 'DAFTAR_HADIR'] as const) {
      if (!attachments.some((a) => a.docType === colType)) {
        const colDoc = findCollectiveDocForStudent(student, colType, db.collective_documents);
        if (colDoc) {
          const loaded = await loadUploadedFile(colDoc.gdrive_file_id);
          if (loaded) {
            attachments.push({
              docType: colType,
              mimeType: loaded.mimeType,
              base64: loaded.buffer.toString('base64'),
              fileName: loaded.fileName,
            });
          }
        }
      }
    }

    // Hemat token: jika siswa belum punya berkas sama sekali, lewati
    if (attachments.length === 0) {
      continue;
    }

    const aiResult = await analyzeStudentDocumentsWithAI(student, attachments, minAttendance);
    const ex = aiResult.data_ekstraksi;

    const extractedNik = ex.nik_siswa?.nilai || student.nik || '';
    const extractedNoKK = ex.nomor_kk?.nilai || student.no_kk || '';
    const extractedBirth = ex.tanggal_lahir?.nilai || student.tanggal_lahir || '';
    const extractedGender = (ex.jenis_kelamin?.nilai === 'L' || ex.jenis_kelamin?.nilai === 'P'
      ? ex.jenis_kelamin.nilai
      : student.jenis_kelamin) as 'L' | 'P' | '';

    const anomalies = [...(aiResult.hasil_validasi_silang?.daftar_anomali || [])];

    // Guardrail 1: Validasi Matematika 16 Digit NIK (Post-AI)
    if (extractedNik && extractedBirth && (extractedGender === 'L' || extractedGender === 'P')) {
      const nikCheck = validateNikWithBirthDate(extractedNik, extractedBirth, extractedGender);
      if (!nikCheck.valid && nikCheck.reason) {
        anomalies.push(`Guardrail NIK: ${nikCheck.reason}`);
      }
    } else if (!extractedNik) {
      anomalies.push('NIK belum terbaca dari Kartu Keluarga (KK).');
    }

    // Guardrail 2: Ambang Batas Kehadiran BOSP
    const pct = aiResult.analisis_kehadiran?.persentase_hadir ?? null;
    if (pct !== null && pct < minAttendance) {
      const msg = `Kehadiran ${pct}% di bawah ambang batas minimal BOSP (${minAttendance}%).`;
      if (!anomalies.some((a) => a.includes('ambang batas'))) {
        anomalies.push(msg);
      }
    }

    // Guardrail 3: Paket A tidak wajib Ijazah (bersihkan false alarm jika ada)
    const cleanedAnomalies = !isIjazahRequired(student.paket)
      ? anomalies.filter((a) => !a.toLowerCase().includes('ijazah'))
      : anomalies;

    const idx = db.students.findIndex((s) => s.id === student.id);
    if (idx >= 0) {
      db.students[idx] = {
        ...db.students[idx],
        nik: extractedNik,
        no_kk: extractedNoKK,
        tempat_lahir: ex.tempat_lahir?.nilai || student.tempat_lahir,
        tanggal_lahir: extractedBirth,
        jenis_kelamin: extractedGender,
        nama_ibu: ex.nama_ibu_kandung?.nilai || student.nama_ibu,
        alamat_singkat: ex.alamat_singkat?.nilai || student.alamat_singkat,
        attendance_pct: pct,
        ai_result: aiResult,
        anomaly_flags: Array.from(new Set(cleanedAnomalies)),
        bosp_status:
          student.bosp_status === 'VALID_BOSP' ? 'VALID_BOSP' : 'READY_TO_VERIFY',
        updated_at: now,
      };
    }

    processedCount += 1;
  }

  await writeDatabase(db);

  return NextResponse.json({
    ok: true,
    processedCount,
    keyPool: getKeyPoolSummary(),
  });
}
