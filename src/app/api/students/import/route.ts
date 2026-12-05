import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { readDatabase, writeDatabase } from '@/lib/storage-adapter';
import type { PaketType, Student } from '@/types/bosp';

interface ImportRow {
  paket?: string;
  tingkat?: string;
  rombel?: string;
  nama?: string;
  nisn?: string;
}

function normalizePaket(raw: string): PaketType {
  const up = (raw || '').toUpperCase().replace('PAKET', '').trim();
  if (up.startsWith('A')) return 'A';
  if (up.startsWith('B')) return 'B';
  return 'C';
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as { pkbmId?: string; rows?: ImportRow[] };
  const rows = body.rows || [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: 'Data Excel kosong.' }, { status: 400 });
  }

  const db = await readDatabase();
  const pkbmId = session.role === 'PKBM' ? session.pkbmId : body.pkbmId;
  if (!pkbmId) {
    return NextResponse.json({ error: 'PKBM tidak ditentukan.' }, { status: 400 });
  }

  const pkbm = db.pkbm_accounts.find((p) => p.id === pkbmId);
  if (!pkbm) {
    return NextResponse.json({ error: 'PKBM tidak ditemukan.' }, { status: 404 });
  }
  if (session.role === 'PKBM' && pkbm.is_locked) {
    return NextResponse.json(
      { error: 'Data PKBM sudah dikunci (finalisasi) oleh Dinas. Hubungi Admin jika butuh pembukaan kunci.' },
      { status: 403 }
    );
  }

  const activePeriod = db.app_settings.active_period;
  const now = new Date().toISOString();
  const existingKeys = new Set(
    db.students
      .filter((s) => s.pkbm_id === pkbmId && s.period === activePeriod)
      .map((s) => `${s.nama.toLowerCase()}|${s.nisn.trim()}`)
  );

  const created: Student[] = [];
  let skippedDuplicates = 0;

  for (const row of rows) {
    const nama = String(row.nama || '').trim();
    if (!nama) continue;

    const paket = normalizePaket(String(row.paket || 'C'));
    const tingkat = String(row.tingkat || '').trim() || (paket === 'A' ? 'Kelas 6' : paket === 'B' ? 'Kelas 9' : 'Kelas 12');
    const rombel = String(row.rombel || '').trim();
    const nisn = String(row.nisn || '').replace(/\D/g, '').trim();
    const dedupKey = `${nama.toLowerCase()}|${nisn}`;

    if (existingKeys.has(dedupKey)) {
      skippedDuplicates += 1;
      continue;
    }
    existingKeys.add(dedupKey);

    const student: Student = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      pkbm_id: pkbmId,
      period: activePeriod,
      paket,
      tingkat,
      rombel,
      nama,
      nisn,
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
    };

    db.students.push(student);
    created.push(student);
  }

  await writeDatabase(db);

  return NextResponse.json({
    ok: true,
    importedCount: created.length,
    skippedDuplicates,
    students: created,
  });
}
