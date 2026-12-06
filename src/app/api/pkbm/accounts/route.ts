import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSession, hashPassword } from '@/lib/auth';
import { isGasConfigured, readDatabase, writeDatabase } from '@/lib/storage-adapter';

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await readDatabase();
  const list = db.pkbm_accounts.map((a) => ({
    id: a.id,
    nama_pkbm: a.nama_pkbm,
    username: a.username,
    npsn: a.npsn,
    display_initial_password: a.display_initial_password,
    must_change_password: a.must_change_password,
    kecamatan: a.kecamatan,
    nama_operator: a.nama_operator || '',
    wa_operator: a.wa_operator,
    is_locked: a.is_locked,
    updated_at: a.updated_at,
    student_count: db.students.filter((s) => s.pkbm_id === a.id && s.period === db.app_settings.active_period).length,
  }));

  return NextResponse.json({
    ok: true,
    storageMode: isGasConfigured() ? 'GOOGLE_APPS_SCRIPT' : 'LOCAL_FALLBACK',
    activePeriod: db.app_settings.active_period,
    accounts: list,
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    nama_pkbm?: string;
    npsn?: string;
    kecamatan?: string;
    wa_operator?: string;
  };

  const namaPkbm = (body.nama_pkbm || '').trim();
  const npsn = (body.npsn || '').trim();
  if (!namaPkbm || !npsn) {
    return NextResponse.json({ error: 'Nama PKBM dan NPSN wajib diisi.' }, { status: 400 });
  }

  const db = await readDatabase();
  const exists = db.pkbm_accounts.some(
    (a) => a.npsn.toLowerCase() === npsn.toLowerCase() || a.nama_pkbm.toLowerCase() === namaPkbm.toLowerCase()
  );
  if (exists) {
    return NextResponse.json({ error: 'PKBM dengan nama atau NPSN tersebut sudah terdaftar.' }, { status: 409 });
  }

  const newAccount = {
    id: `pkbm-${crypto.randomUUID().slice(0, 8)}`,
    nama_pkbm: namaPkbm,
    username: namaPkbm,
    npsn,
    password_hash: hashPassword(npsn),
    display_initial_password: npsn,
    must_change_password: true,
    kecamatan: (body.kecamatan || '').trim(),
    nama_operator: '',
    wa_operator: (body.wa_operator || '').trim(),
    is_locked: false,
    updated_at: new Date().toISOString(),
  };

  db.pkbm_accounts.push(newAccount);
  await writeDatabase(db);

  return NextResponse.json({ ok: true, account: newAccount });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    id?: string;
    action?: 'reset_to_npsn' | 'set_password' | 'toggle_lock' | 'update_info';
    newPassword?: string;
    mustChangePassword?: boolean;
    kecamatan?: string;
    wa_operator?: string;
  };

  if (!body.id || !body.action) {
    return NextResponse.json({ error: 'Parameter id dan action wajib diisi.' }, { status: 400 });
  }

  const db = await readDatabase();
  const idx = db.pkbm_accounts.findIndex((a) => a.id === body.id);
  if (idx === -1) {
    return NextResponse.json({ error: 'Akun PKBM tidak ditemukan.' }, { status: 404 });
  }

  const acc = db.pkbm_accounts[idx];
  const now = new Date().toISOString();

  if (body.action === 'reset_to_npsn') {
    db.pkbm_accounts[idx] = {
      ...acc,
      password_hash: hashPassword(acc.npsn),
      display_initial_password: acc.npsn,
      must_change_password: true,
      updated_at: now,
    };
  } else if (body.action === 'set_password') {
    const pw = (body.newPassword || '').trim();
    if (pw.length < 5) {
      return NextResponse.json({ error: 'Password minimal 5 karakter.' }, { status: 400 });
    }
    db.pkbm_accounts[idx] = {
      ...acc,
      password_hash: hashPassword(pw),
      display_initial_password: pw, // Admin bisa melihat password yang baru diset
      must_change_password: Boolean(body.mustChangePassword),
      updated_at: now,
    };
  } else if (body.action === 'toggle_lock') {
    db.pkbm_accounts[idx] = {
      ...acc,
      is_locked: !acc.is_locked,
      updated_at: now,
    };
  } else if (body.action === 'update_info') {
    db.pkbm_accounts[idx] = {
      ...acc,
      kecamatan: body.kecamatan ?? acc.kecamatan,
      wa_operator: body.wa_operator ?? acc.wa_operator,
      updated_at: now,
    };
  }

  await writeDatabase(db);
  return NextResponse.json({ ok: true, account: db.pkbm_accounts[idx] });
}
