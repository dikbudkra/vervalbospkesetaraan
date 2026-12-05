import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { readDatabase, writeDatabase } from '@/lib/storage-adapter';

/**
 * Membuat 1 Batch Magic Link Revisi untuk seluruh siswa berstatus REVISION_REQUESTED di 1 PKBM.
 * Masa berlaku 7 hari (bisa diperpanjang oleh Admin).
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as { pkbmId?: string; extendDays?: number };
  if (!body.pkbmId) {
    return NextResponse.json({ error: 'pkbmId wajib diisi.' }, { status: 400 });
  }

  const db = await readDatabase();
  const pkbm = db.pkbm_accounts.find((p) => p.id === body.pkbmId);
  if (!pkbm) {
    return NextResponse.json({ error: 'PKBM tidak ditemukan.' }, { status: 404 });
  }

  const activePeriod = db.app_settings.active_period;
  const revisionStudents = db.students.filter(
    (s) => s.pkbm_id === pkbm.id && s.period === activePeriod && s.bosp_status === 'REVISION_REQUESTED'
  );

  if (revisionStudents.length === 0) {
    return NextResponse.json(
      { error: 'Belum ada siswa berstatus PERLU REVISI di PKBM ini.' },
      { status: 400 }
    );
  }

  const days = body.extendDays || 7;
  const now = new Date();
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const slug = pkbm.nama_pkbm.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20);
  const token = `${slug}-${crypto.randomBytes(5).toString('hex')}`;

  const batch = {
    token,
    pkbm_id: pkbm.id,
    created_by: session.username,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
    status: 'OPEN' as const,
    student_ids: revisionStudents.map((s) => s.id),
  };

  db.revision_batches.push(batch);
  await writeDatabase(db);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const magicUrl = `${baseUrl}/revisi/${token}`;
  const waText = [
    `Yth. Operator *${pkbm.nama_pkbm}* (NPSN: ${pkbm.npsn}),`,
    `Hasil Verifikasi BOSP Kesetaraan (${activePeriod}) menemukan *${revisionStudents.length} siswa* dengan berkas yang perlu diperbaiki/diunggah ulang.`,
    ``,
    `Silakan buka tautan Batch Revisi berikut (berlaku 7 hari):`,
    magicUrl,
    ``,
    `Masukkan NPSN *${pkbm.npsn}* saat membuka halaman untuk verifikasi keamanan. Anda dapat mengganti banyak berkas sekaligus lewat Drag & Drop atau kamera HP.`,
    `Terima kasih — Tim Verifikator BOSP Dinas Pendidikan.`,
  ].join('\n');

  const cleanWa = (pkbm.wa_operator || '').replace(/\D/g, '');
  const waLink = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(waText)}`
    : `https://wa.me/?text=${encodeURIComponent(waText)}`;

  return NextResponse.json({
    ok: true,
    batch,
    magicUrl,
    waText,
    waLink,
    studentCount: revisionStudents.length,
  });
}
