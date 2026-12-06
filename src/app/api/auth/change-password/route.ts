import { NextResponse } from 'next/server';
import { getSession, hashPassword, setSessionCookie, verifyPassword } from '@/lib/auth';
import { readDatabase, writeDatabase } from '@/lib/storage-adapter';

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'PKBM' || !session.pkbmId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    currentPassword?: string;
    newPassword?: string;
    namaOperator?: string;
    waOperator?: string;
  };
  const currentPassword = (body.currentPassword || '').trim();
  const newPassword = (body.newPassword || '').trim();
  const namaOperator = (body.namaOperator || '').trim();
  const waOperator = (body.waOperator || '').replace(/\D/g, '').trim();

  if (newPassword.length < 6) {
    return NextResponse.json({ error: 'Password baru minimal 6 karakter.' }, { status: 400 });
  }
  if (!namaOperator) {
    return NextResponse.json({ error: 'Nama Operator PKBM/SKB wajib diisi.' }, { status: 400 });
  }
  if (waOperator.length < 9) {
    return NextResponse.json({ error: 'Nomor WhatsApp Operator wajib diisi dengan benar (contoh: 0812xxx / 62812xxx).' }, { status: 400 });
  }

  const normalizedWa = waOperator.startsWith('0') ? `62${waOperator.slice(1)}` : waOperator;

  const db = await readDatabase();
  const idx = db.pkbm_accounts.findIndex((a) => a.id === session.pkbmId);
  if (idx === -1) {
    return NextResponse.json({ error: 'Akun PKBM tidak ditemukan.' }, { status: 404 });
  }

  const account = db.pkbm_accounts[idx];
  if (!verifyPassword(currentPassword, account.password_hash)) {
    return NextResponse.json({ error: 'Password saat ini tidak cocok.' }, { status: 400 });
  }
  if (newPassword === account.npsn) {
    return NextResponse.json(
      { error: 'Password baru tidak boleh sama dengan NPSN default.' },
      { status: 400 }
    );
  }

  db.pkbm_accounts[idx] = {
    ...account,
    password_hash: hashPassword(newPassword),
    display_initial_password: '',
    must_change_password: false,
    nama_operator: namaOperator,
    wa_operator: normalizedWa,
    updated_at: new Date().toISOString(),
  };

  await writeDatabase(db);
  await setSessionCookie({
    role: 'PKBM',
    username: account.username,
    pkbmId: account.id,
    namaPkbm: account.nama_pkbm,
    mustChangePassword: false,
  });

  return NextResponse.json({ ok: true });
}
