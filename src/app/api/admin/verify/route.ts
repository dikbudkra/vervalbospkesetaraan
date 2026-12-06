import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { patchStudentVerificationInStorage, readDatabase } from '@/lib/storage-adapter';
import type { BospStatus, DocType, SubstituteDocs } from '@/types/bosp';

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    studentId: string;
    status: BospStatus;
    notes?: string;
    substituteDocs?: SubstituteDocs;
    rejectedDocs?: Array<{ docType: DocType; reason: string }>;
    manualIdentityPatch?: {
      nik?: string;
      no_kk?: string;
      tempat_lahir?: string;
      tanggal_lahir?: string;
      jenis_kelamin?: 'L' | 'P' | '';
      nama_ibu?: string;
      attendance_pct?: number | null;
    };
  };

  if (!body.studentId || !body.status) {
    return NextResponse.json({ error: 'studentId dan status wajib diisi.' }, { status: 400 });
  }

  const db = await readDatabase();
  const idx = db.students.findIndex((s) => s.id === body.studentId);
  if (idx === -1) {
    return NextResponse.json({ error: 'Siswa tidak ditemukan.' }, { status: 404 });
  }

  const prev = db.students[idx];
  const now = new Date().toISOString();

  // Update status per-dokumen
  if (body.status === 'VALID_BOSP') {
    db.student_documents = db.student_documents.map((d) =>
      d.student_id === prev.id
        ? { ...d, verification_status: 'VALID', rejection_reason: '', updated_at: now }
        : d
    );
  } else if (body.status === 'REVISION_REQUESTED' && Array.isArray(body.rejectedDocs)) {
    const rejectMap = new Map(body.rejectedDocs.map((r) => [r.docType, r.reason]));
    // Update dokumen yang sudah ada
    db.student_documents = db.student_documents.map((d) => {
      if (d.student_id !== prev.id) return d;
      if (rejectMap.has(d.doc_type)) {
        return {
          ...d,
          verification_status: 'REJECTED',
          rejection_reason: rejectMap.get(d.doc_type) || 'Berkas buram/tidak sesuai, mohon unggah ulang.',
          updated_at: now,
        };
      }
      return d;
    });
    // Jika berkas yang diminta revisi belum pernah diunggah, buat placeholder REJECTED agar muncul di Magic Link!
    for (const [docType, reason] of rejectMap.entries()) {
      const exists = db.student_documents.some(
        (d) => d.student_id === prev.id && d.doc_type === docType
      );
      if (!exists) {
        db.student_documents.push({
          id: `doc-${crypto.randomUUID().slice(0, 8)}`,
          student_id: prev.id,
          pkbm_id: prev.pkbm_id,
          doc_type: docType,
          upload_mode: 'PER_SISWA',
          file_name: '',
          mime_type: '',
          file_hash: '',
          gdrive_file_id: '',
          verification_status: 'REJECTED',
          rejection_reason: reason || 'Berkas belum diunggah.',
          substitute_label: '',
          updated_at: now,
        });
      }
    }
  }

  const patch = body.manualIdentityPatch || {};
  db.students[idx] = {
    ...prev,
    nik: patch.nik ?? prev.nik,
    no_kk: patch.no_kk ?? prev.no_kk,
    tempat_lahir: patch.tempat_lahir ?? prev.tempat_lahir,
    tanggal_lahir: patch.tanggal_lahir ?? prev.tanggal_lahir,
    jenis_kelamin: patch.jenis_kelamin ?? prev.jenis_kelamin,
    nama_ibu: patch.nama_ibu ?? prev.nama_ibu,
    attendance_pct: patch.attendance_pct !== undefined ? patch.attendance_pct : prev.attendance_pct,
    substitute_docs: body.substituteDocs ?? prev.substitute_docs,
    bosp_status: body.status,
    verifier_notes: body.notes ?? prev.verifier_notes,
    updated_at: now,
  };

  const logEntry = {
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    student_id: prev.id,
    pkbm_id: prev.pkbm_id,
    verifier_username: session.username,
    prev_status: prev.bosp_status,
    new_status: body.status,
    notes: body.notes || (body.rejectedDocs?.map((r) => `${r.docType}: ${r.reason}`).join('; ') || '-'),
    created_at: now,
  };
  db.verification_logs.push(logEntry);

  const studentDocsAfter = db.student_documents.filter((d) => d.student_id === prev.id);
  await patchStudentVerificationInStorage({
    fullState: db,
    student: db.students[idx],
    updatedDocs: studentDocsAfter,
    log: logEntry,
  });
  return NextResponse.json({ ok: true, student: db.students[idx] });
}
