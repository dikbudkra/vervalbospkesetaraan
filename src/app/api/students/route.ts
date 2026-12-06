import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { isGasConfigured, readDatabase, writeDatabase } from '@/lib/storage-adapter';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const requestedPkbmId = searchParams.get('pkbmId');
  const requestedPeriod = searchParams.get('period');

  const db = await readDatabase();
  const activePeriod = requestedPeriod || db.app_settings.active_period;

  let pkbmId = session.role === 'PKBM' ? session.pkbmId : requestedPkbmId || undefined;
  if (session.role === 'PKBM' && !pkbmId) {
    return NextResponse.json({ error: 'PKBM tidak valid.' }, { status: 403 });
  }

  const students = db.students.filter((s) => {
    if (s.period !== activePeriod) return false;
    if (pkbmId && s.pkbm_id !== pkbmId) return false;
    return true;
  });

  const studentIds = new Set(students.map((s) => s.id));
  const studentDocs = db.student_documents.filter((d) => studentIds.has(d.student_id));
  const collectiveDocs = db.collective_documents.filter((c) => {
    if (c.period !== activePeriod) return false;
    if (pkbmId && c.pkbm_id !== pkbmId) return false;
    return true;
  });

  const pkbmAccount = pkbmId ? db.pkbm_accounts.find((p) => p.id === pkbmId) : null;

  return NextResponse.json({
    ok: true,
    storageMode: isGasConfigured() ? 'GOOGLE_APPS_SCRIPT' : 'LOCAL_FALLBACK',
    period: activePeriod,
    settings: db.app_settings,
    pkbm: pkbmAccount
      ? {
          id: pkbmAccount.id,
          nama_pkbm: pkbmAccount.nama_pkbm,
          npsn: pkbmAccount.npsn,
          kecamatan: pkbmAccount.kecamatan,
          wa_operator: pkbmAccount.wa_operator,
          is_locked: pkbmAccount.is_locked,
        }
      : null,
    students,
    student_documents: studentDocs,
    collective_documents: collectiveDocs,
  });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get('id');
  if (!studentId) {
    return NextResponse.json({ error: 'ID siswa wajib diisi.' }, { status: 400 });
  }

  const db = await readDatabase();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    return NextResponse.json({ error: 'Siswa tidak ditemukan.' }, { status: 404 });
  }

  if (session.role === 'PKBM') {
    if (student.pkbm_id !== session.pkbmId) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }
    const pkbm = db.pkbm_accounts.find((p) => p.id === session.pkbmId);
    if (pkbm?.is_locked) {
      return NextResponse.json(
        { error: 'Data PKBM sudah dikunci (finalisasi) oleh Dinas. Tidak dapat menghapus siswa.' },
        { status: 403 }
      );
    }
  }

  db.students = db.students.filter((s) => s.id !== studentId);
  db.student_documents = db.student_documents.filter((d) => d.student_id !== studentId);
  await writeDatabase(db);

  return NextResponse.json({ ok: true });
}
