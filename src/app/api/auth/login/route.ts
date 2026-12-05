import { NextResponse } from 'next/server';
import { getAdminCredentials, setSessionCookie, verifyPassword } from '@/lib/auth';
import { readDatabase } from '@/lib/storage-adapter';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      role?: 'ADMIN' | 'PKBM';
      username?: string;
      password?: string;
    };

    const username = (body.username || '').trim();
    const password = (body.password || '').trim();
    if (!username || !password) {
      return NextResponse.json({ error: 'Username dan password wajib diisi.' }, { status: 400 });
    }

    // 1. Cek Login Admin Dinas
    const adminCreds = getAdminCredentials();
    if (
      body.role === 'ADMIN' ||
      (username.toLowerCase() === adminCreds.username.toLowerCase() && password === adminCreds.password)
    ) {
      if (username.toLowerCase() !== adminCreds.username.toLowerCase() || password !== adminCreds.password) {
        return NextResponse.json({ error: 'Username atau password Admin salah.' }, { status: 401 });
      }
      await setSessionCookie({ role: 'ADMIN', username: adminCreds.username });
      return NextResponse.json({ ok: true, role: 'ADMIN', redirectTo: '/admin' });
    }

    // 2. Cek Login Operator PKBM (Username = Nama PKBM, Default Password = NPSN)
    const db = await readDatabase();
    const account = db.pkbm_accounts.find(
      (p) =>
        p.username.toLowerCase() === username.toLowerCase() ||
        p.nama_pkbm.toLowerCase() === username.toLowerCase() ||
        p.npsn.toLowerCase() === username.toLowerCase()
    );

    if (!account || !verifyPassword(password, account.password_hash)) {
      return NextResponse.json(
        { error: 'Nama PKBM atau password tidak sesuai. Password awal adalah NPSN masing-masing.' },
        { status: 401 }
      );
    }

    await setSessionCookie({
      role: 'PKBM',
      username: account.username,
      pkbmId: account.id,
      namaPkbm: account.nama_pkbm,
      mustChangePassword: account.must_change_password,
    });

    return NextResponse.json({
      ok: true,
      role: 'PKBM',
      mustChangePassword: account.must_change_password,
      redirectTo: account.must_change_password ? '/pkbm/change-password' : '/pkbm',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses login.' },
      { status: 500 }
    );
  }
}
