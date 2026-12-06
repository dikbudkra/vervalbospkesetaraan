import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { readDatabase, saveUploadedFile, writeDatabase } from '@/lib/storage-adapter';
import { getRequiredDocTypesForPaket } from '@/lib/validators';
import { DOC_META, type DocType, type PaketType, type UploadMode } from '@/types/bosp';

export async function POST(req: Request) {
  const session = await getSession();
  const body = (await req.json()) as {
    uploadMode: UploadMode | 'PDF_GABUNGAN';
    docType?: DocType;
    studentId?: string;
    pkbmId?: string;
    paket?: PaketType | 'SEMUA';
    tingkat?: string;
    rombel?: string;
    periodeAbsen?: string;
    substituteLabel?: string;
    fileName: string;
    mimeType: string;
    base64: string;
    revisionToken?: string;
    revisionNpsn?: string;
  };

  if (!body.base64 || !body.fileName || (body.uploadMode !== 'PDF_GABUNGAN' && !body.docType)) {
    return NextResponse.json({ error: 'Parameter upload berkas tidak lengkap.' }, { status: 400 });
  }

  const db = await readDatabase();
  let authorizedPkbmId: string | undefined;
  let isViaMagicLink = false;

  if (session) {
    authorizedPkbmId = session.role === 'PKBM' ? session.pkbmId : body.pkbmId;
  } else if (body.revisionToken) {
    const batch = db.revision_batches.find((b) => b.token === body.revisionToken);
    if (!batch || new Date(batch.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: 'Magic Link revisi tidak valid atau sudah kedaluwarsa.' }, { status: 401 });
    }
    const batchPkbm = db.pkbm_accounts.find((p) => p.id === batch.pkbm_id);
    if (!batchPkbm || batchPkbm.npsn.toLowerCase() !== (body.revisionNpsn || '').trim().toLowerCase()) {
      return NextResponse.json({ error: 'Verifikasi NPSN Magic Link tidak cocok.' }, { status: 401 });
    }
    authorizedPkbmId = batch.pkbm_id;
    isViaMagicLink = true;
  } else {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!authorizedPkbmId) {
    return NextResponse.json({ error: 'PKBM tidak teridentifikasi.' }, { status: 400 });
  }

  const pkbm = db.pkbm_accounts.find((p) => p.id === authorizedPkbmId);
  if (!pkbm) {
    return NextResponse.json({ error: 'PKBM tidak ditemukan.' }, { status: 404 });
  }
  if ((session?.role === 'PKBM' || isViaMagicLink) && pkbm.is_locked) {
    return NextResponse.json(
      { error: 'Data PKBM sudah dikunci (finalisasi) oleh Dinas. Upload ditolak.' },
      { status: 403 }
    );
  }

  const activePeriod = db.app_settings.active_period;
  const now = new Date().toISOString();

  // MODE 0: 1 FILE PDF GABUNGAN UNTUK SEMUA BERKAS SISWA
  if (body.uploadMode === 'PDF_GABUNGAN') {
    if (!body.studentId) {
      return NextResponse.json({ error: 'studentId wajib diisi untuk PDF Gabungan.' }, { status: 400 });
    }
    const studentIdx = db.students.findIndex((s) => s.id === body.studentId && s.pkbm_id === pkbm.id);
    if (studentIdx === -1) {
      return NextResponse.json({ error: 'Siswa tidak ditemukan pada PKBM ini.' }, { status: 404 });
    }
    const student = db.students[studentIdx];
    const studentFolder = `${student.nama}_${student.nisn || student.id}`;
    const folderParts = [
      student.period || activePeriod,
      `PKBM_${pkbm.nama_pkbm}`,
      `Paket_${student.paket}`,
      `Tingkat_${student.tingkat}`,
      studentFolder,
    ];
    const existingOld = db.student_documents.find(
      (d) => d.student_id === student.id && d.upload_mode === 'PDF_GABUNGAN' && d.gdrive_file_id
    );
    const saved = await saveUploadedFile({
      folderParts,
      fileName: '00_Berkas_Gabungan.pdf',
      mimeType: body.mimeType || 'application/pdf',
      base64: body.base64,
      replaceFileId: existingOld?.gdrive_file_id,
    });

    const requiredTypes = getRequiredDocTypesForPaket(student.paket);
    for (const dt of requiredTypes) {
      const existingIdx = db.student_documents.findIndex(
        (d) => d.student_id === student.id && d.doc_type === dt
      );
      const docRecord = {
        id: existingIdx >= 0 ? db.student_documents[existingIdx].id : `doc-${crypto.randomUUID().slice(0, 8)}`,
        student_id: student.id,
        pkbm_id: pkbm.id,
        doc_type: dt,
        upload_mode: 'PDF_GABUNGAN' as const,
        file_name: '00_Berkas_Gabungan.pdf',
        mime_type: body.mimeType || 'application/pdf',
        file_hash: saved.fileHash,
        gdrive_file_id: saved.fileId,
        verification_status: 'PENDING' as const,
        rejection_reason: '',
        substitute_label: 'PDF Gabungan',
        updated_at: now,
      };
      if (existingIdx >= 0) {
        db.student_documents[existingIdx] = docRecord;
      } else {
        db.student_documents.push(docRecord);
      }
    }

    await writeDatabase(db);
    return NextResponse.json({ ok: true, mode: 'PDF_GABUNGAN', fileId: saved.fileId });
  }

  const docType = body.docType!;
  const meta = DOC_META[docType];
  const ext = body.mimeType === 'application/pdf' ? '.pdf' : '.jpg';

  // MODE 1: KOLEKTIF (Khusus BUKU_INDUK & DAFTAR_HADIR)
  if (body.uploadMode === 'KOLEKTIF') {
    if (docType !== 'BUKU_INDUK' && docType !== 'DAFTAR_HADIR') {
      return NextResponse.json(
        { error: 'Mode kolektif hanya tersedia untuk Buku Induk dan Daftar Hadir.' },
        { status: 400 }
      );
    }

    const paket = body.paket || 'SEMUA';
    const tingkat = (body.tingkat || 'SEMUA').trim();
    const rombel = (body.rombel || '').trim();
    const existingIdx = db.collective_documents.findIndex(
      (c) =>
        c.pkbm_id === pkbm.id &&
        c.period === activePeriod &&
        c.doc_type === docType &&
        c.paket === paket &&
        c.tingkat === tingkat &&
        c.rombel === rombel
    );

    const replaceFileId = existingIdx >= 0 ? db.collective_documents[existingIdx].gdrive_file_id : undefined;
    const folderParts = [
      activePeriod,
      `PKBM_${pkbm.nama_pkbm}`,
      paket === 'SEMUA' ? 'Semua_Paket' : `Paket_${paket}`,
      tingkat === 'SEMUA' ? 'Semua_Tingkat' : `Tingkat_${tingkat}`,
      '00_Kolektif_Rombel',
    ];
    const cleanFileName = `${meta.filePrefix}_Kolektif_${paket}_${tingkat}${ext}`;

    const saved = await saveUploadedFile({
      folderParts,
      fileName: cleanFileName,
      mimeType: body.mimeType,
      base64: body.base64,
      replaceFileId,
    });

    const record = {
      id: existingIdx >= 0 ? db.collective_documents[existingIdx].id : `col-${crypto.randomUUID().slice(0, 8)}`,
      pkbm_id: pkbm.id,
      period: activePeriod,
      paket,
      tingkat,
      rombel,
      doc_type: docType,
      periode_absen: body.periodeAbsen || activePeriod,
      file_name: cleanFileName,
      mime_type: body.mimeType,
      file_hash: saved.fileHash,
      gdrive_file_id: saved.fileId,
      ai_page_index: {},
      updated_at: now,
    };

    if (existingIdx >= 0) {
      db.collective_documents[existingIdx] = record;
    } else {
      db.collective_documents.push(record);
    }

    await writeDatabase(db);
    return NextResponse.json({ ok: true, mode: 'KOLEKTIF', document: record });
  }

  // MODE 2: PER SISWA
  if (!body.studentId) {
    return NextResponse.json({ error: 'studentId wajib diisi untuk mode per siswa.' }, { status: 400 });
  }

  const studentIdx = db.students.findIndex((s) => s.id === body.studentId && s.pkbm_id === pkbm.id);
  if (studentIdx === -1) {
    return NextResponse.json({ error: 'Siswa tidak ditemukan pada PKBM ini.' }, { status: 404 });
  }
  const student = db.students[studentIdx];

  const existingDocIdx = db.student_documents.findIndex(
    (d) => d.student_id === student.id && d.doc_type === docType
  );
  const replaceFileId = existingDocIdx >= 0 ? db.student_documents[existingDocIdx].gdrive_file_id : undefined;

  const studentFolder = `${student.nama}_${student.nisn || student.id}`;
  const folderParts = [
    student.period || activePeriod,
    `PKBM_${pkbm.nama_pkbm}`,
    `Paket_${student.paket}`,
    `Tingkat_${student.tingkat}`,
    studentFolder,
  ];
  const cleanFileName = `${meta.filePrefix}${ext}`;

  const saved = await saveUploadedFile({
    folderParts,
    fileName: cleanFileName,
    mimeType: body.mimeType,
    base64: body.base64,
    replaceFileId,
  });

  const docRecord = {
    id: existingDocIdx >= 0 ? db.student_documents[existingDocIdx].id : `doc-${crypto.randomUUID().slice(0, 8)}`,
    student_id: student.id,
    pkbm_id: pkbm.id,
    doc_type: docType,
    upload_mode: 'PER_SISWA' as const,
    file_name: cleanFileName,
    mime_type: body.mimeType,
    file_hash: saved.fileHash,
    gdrive_file_id: saved.fileId,
    verification_status: 'PENDING' as const,
    rejection_reason: '',
    substitute_label: (body.substituteLabel || '').trim(),
    updated_at: now,
  };

  if (existingDocIdx >= 0) {
    db.student_documents[existingDocIdx] = docRecord;
  } else {
    db.student_documents.push(docRecord);
  }

  // Jika mengganti berkas revisi, ubah status siswa agar siap diverifikasi ulang
  if (student.bosp_status === 'REVISION_REQUESTED') {
    const stillRejected = db.student_documents.some(
      (d) => d.student_id === student.id && d.verification_status === 'REJECTED'
    );
    if (!stillRejected) {
      db.students[studentIdx] = {
        ...student,
        bosp_status: 'READY_TO_VERIFY',
        updated_at: now,
      };
    }
  }

  await writeDatabase(db);
  return NextResponse.json({ ok: true, mode: 'PER_SISWA', document: docRecord });
}
