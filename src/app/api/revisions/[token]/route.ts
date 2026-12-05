import { NextResponse } from 'next/server';
import { readDatabase, writeDatabase } from '@/lib/storage-adapter';

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const { searchParams } = new URL(req.url);
  const npsn = (searchParams.get('npsn') || '').trim();

  const db = await readDatabase();
  const batch = db.revision_batches.find((b) => b.token === token);
  if (!batch) {
    return NextResponse.json({ error: 'Magic Link revisi tidak ditemukan.' }, { status: 404 });
  }

  const isExpired = new Date(batch.expires_at).getTime() < Date.now();
  const pkbm = db.pkbm_accounts.find((p) => p.id === batch.pkbm_id);
  if (!pkbm) {
    return NextResponse.json({ error: 'PKBM tidak ditemukan.' }, { status: 404 });
  }

  // Sebelum verifikasi NPSN, hanya kirim info umum (tidak membocorkan data siswa!)
  if (!npsn) {
    return NextResponse.json({
      ok: true,
      lockedByNpsn: true,
      isExpired,
      pkbmName: pkbm.nama_pkbm,
      expiresAt: batch.expires_at,
      status: batch.status,
      isPkbmLocked: pkbm.is_locked,
    });
  }

  if (pkbm.npsn.toLowerCase() !== npsn.toLowerCase()) {
    return NextResponse.json({ error: 'NPSN tidak cocok dengan PKBM pemilik tautan revisi ini.' }, { status: 401 });
  }

  if (isExpired) {
    return NextResponse.json(
      { error: 'Tautan Magic Link sudah kedaluwarsa (> 7 hari). Hubungi Admin Dinas untuk perpanjangan.' },
      { status: 410 }
    );
  }

  // Ambil hanya siswa yang ada berkas REJECTED atau berstatus REVISION_REQUESTED di batch/PKBM ini
  const targetStudents = db.students.filter(
    (s) =>
      s.pkbm_id === pkbm.id &&
      (batch.student_ids.includes(s.id) || s.bosp_status === 'REVISION_REQUESTED')
  );

  const items = targetStudents.map((s) => {
    const docs = db.student_documents.filter((d) => d.student_id === s.id);
    const rejectedDocs = docs.filter((d) => d.verification_status === 'REJECTED');
    return {
      student: s,
      rejectedDocs,
      allDocs: docs,
    };
  });

  return NextResponse.json({
    ok: true,
    lockedByNpsn: false,
    isExpired: false,
    isPkbmLocked: pkbm.is_locked,
    batch,
    pkbm: {
      id: pkbm.id,
      nama_pkbm: pkbm.nama_pkbm,
      npsn: pkbm.npsn,
    },
    items,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const body = (await req.json()) as { npsn?: string; action?: 'submit' | 'extend' };
  const db = await readDatabase();
  const idx = db.revision_batches.findIndex((b) => b.token === token);
  if (idx === -1) {
    return NextResponse.json({ error: 'Batch tidak ditemukan.' }, { status: 404 });
  }

  const batch = db.revision_batches[idx];
  const pkbm = db.pkbm_accounts.find((p) => p.id === batch.pkbm_id);
  if (!pkbm) {
    return NextResponse.json({ error: 'PKBM tidak ditemukan.' }, { status: 404 });
  }

  if (body.action === 'extend') {
    const extended = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.revision_batches[idx] = { ...batch, expires_at: extended, status: 'OPEN' };
    await writeDatabase(db);
    return NextResponse.json({ ok: true, batch: db.revision_batches[idx] });
  }

  if (pkbm.npsn.toLowerCase() !== (body.npsn || '').trim().toLowerCase()) {
    return NextResponse.json({ error: 'NPSN tidak valid.' }, { status: 401 });
  }

  db.revision_batches[idx] = { ...batch, status: 'SUBMITTED' };
  const now = new Date().toISOString();
  db.students = db.students.map((s) => {
    if (s.pkbm_id === pkbm.id && batch.student_ids.includes(s.id) && s.bosp_status === 'REVISION_REQUESTED') {
      const stillHasRejected = db.student_documents.some(
        (d) => d.student_id === s.id && d.verification_status === 'REJECTED'
      );
      if (!stillHasRejected) {
        return { ...s, bosp_status: 'READY_TO_VERIFY', updated_at: now };
      }
    }
    return s;
  });

  await writeDatabase(db);
  return NextResponse.json({ ok: true, batch: db.revision_batches[idx] });
}
