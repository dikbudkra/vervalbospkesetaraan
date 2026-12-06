'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Plus,
  RotateCcw,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import { AdminNav } from '@/components/admin/AdminNav';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { JemprotFooter } from '@/components/ui/JemprotFooter';

interface AccountRow {
  id: string;
  nama_pkbm: string;
  username: string;
  npsn: string;
  display_initial_password: string;
  must_change_password: boolean;
  kecamatan: string;
  nama_operator?: string;
  wa_operator: string;
  is_locked: boolean;
  student_count: number;
}

export default function AdminAccountsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState('');
  const [activePeriod, setActivePeriod] = useState('');
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState('');

  // Form tambah PKBM
  const [namaPkbm, setNamaPkbm] = useState('');
  const [npsn, setNpsn] = useState('');
  const [kecamatan, setKecamatan] = useState('');
  const [waOperator, setWaOperator] = useState('');

  // Modal set password custom
  const [editPwTarget, setEditPwTarget] = useState<AccountRow | null>(null);
  const [customPw, setCustomPw] = useState('');
  const [forceChangeOnLogin, setForceChangeOnLogin] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/pkbm/accounts');
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = await res.json();
      setAccounts(json.accounts || []);
      setStorageMode(json.storageMode || '');
      setActivePeriod(json.activePeriod || '');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  async function handleAddPkbm(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/pkbm/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_pkbm: namaPkbm,
        npsn,
        kecamatan,
        wa_operator: waOperator,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(`Error: ${data.error}`);
      return;
    }
    setNamaPkbm('');
    setNpsn('');
    setKecamatan('');
    setWaOperator('');
    setToast(`PKBM "${data.account.nama_pkbm}" berhasil dibuat! Password awal = NPSN (${data.account.npsn}).`);
    await loadAccounts();
  }

  async function handleResetNpsn(acc: AccountRow) {
    if (!confirm(`Reset password "${acc.nama_pkbm}" kembali ke NPSN (${acc.npsn})?`)) return;
    const res = await fetch('/api/pkbm/accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: acc.id, action: 'reset_to_npsn' }),
    });
    if (res.ok) {
      setToast(`Password ${acc.nama_pkbm} direset ke NPSN (${acc.npsn}). PKBM akan diminta ganti password saat login.`);
      await loadAccounts();
    }
  }

  async function handleSetCustomPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!editPwTarget) return;
    const res = await fetch('/api/pkbm/accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editPwTarget.id,
        action: 'set_password',
        newPassword: customPw,
        mustChangePassword: forceChangeOnLogin,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(`Error: ${data.error}`);
      return;
    }
    setToast(`Password ${editPwTarget.nama_pkbm} berhasil diubah menjadi "${customPw}".`);
    setEditPwTarget(null);
    setCustomPw('');
    await loadAccounts();
  }

  async function handleToggleLock(acc: AccountRow) {
    const res = await fetch('/api/pkbm/accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: acc.id, action: 'toggle_lock' }),
    });
    if (res.ok) {
      setToast(`${acc.nama_pkbm} ${acc.is_locked ? 'dibuka kuncinya' : 'dikunci (finalisasi)'}.`);
      await loadAccounts();
    }
  }

  function copyCreds(acc: AccountRow) {
    const pw = acc.display_initial_password || '(Password sudah diganti mandiri oleh PKBM — reset jika lupa)';
    navigator.clipboard.writeText(`Username: ${acc.username}\nPassword: ${pw}`);
    setToast(`Kredensial ${acc.nama_pkbm} disalin ke clipboard.`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AdminNav storageMode={storageMode} activePeriod={activePeriod} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-700" /> {toast}
            </span>
            <button onClick={() => setToast('')}>✕</button>
          </motion.div>
        )}

        {/* Form Tambah PKBM */}
        <form
          onSubmit={handleAddPkbm}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4"
        >
          <div>
            <h1 className="text-base font-bold text-slate-900">Manajemen Akun &amp; Password PKBM</h1>
            <p className="text-xs text-slate-500">
              Username PKBM = Nama PKBM, password standar awal = NPSN masing-masing (otomatis wajib ganti saat login pertama).
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <input
              type="text"
              required
              value={namaPkbm}
              onChange={(e) => setNamaPkbm(e.target.value)}
              placeholder="Nama PKBM (jadi Username)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs outline-none focus:border-blue-600 sm:col-span-2"
            />
            <input
              type="text"
              required
              value={npsn}
              onChange={(e) => setNpsn(e.target.value)}
              placeholder="NPSN (jadi Password Awal)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-mono outline-none focus:border-blue-600"
            />
            <input
              type="text"
              value={kecamatan}
              onChange={(e) => setKecamatan(e.target.value)}
              placeholder="Kecamatan"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs outline-none focus:border-blue-600"
            />
            <input
              type="text"
              value={waOperator}
              onChange={(e) => setWaOperator(e.target.value)}
              placeholder="No WA (628xxx)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Tambah Akun PKBM
          </button>
        </form>

        {/* Tabel Akun PKBM */}
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Username / Nama PKBM</th>
                    <th className="px-3 py-3">NPSN</th>
                    <th className="px-3 py-3">Password Aktif / Status</th>
                    <th className="px-3 py-3">No. WA Operator</th>
                    <th className="px-3 py-3 text-center">Status Kunci</th>
                    <th className="px-5 py-3 text-right">Kelola Password &amp; Akses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((acc) => {
                    const revealed = revealedIds[acc.id];
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900">{acc.nama_pkbm}</p>
                          <p className="text-[11px] text-slate-500">
                            Kec. {acc.kecamatan || '-'} • {acc.student_count} siswa
                          </p>
                        </td>
                        <td className="px-3 py-3.5 font-mono font-semibold text-slate-700">{acc.npsn}</td>
                        <td className="px-3 py-3.5">
                          {acc.display_initial_password ? (
                            <div className="flex items-center gap-2">
                              <code className="rounded bg-amber-50 px-2 py-1 font-mono font-bold text-amber-900 border border-amber-200">
                                {revealed ? acc.display_initial_password : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedIds((prev) => ({ ...prev, [acc.id]: !prev[acc.id] }))
                                }
                                className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                title="Lihat / Sembunyikan Password"
                              >
                                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyCreds(acc)}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                title="Salin Username & Password"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                              Sudah diganti mandiri oleh PKBM
                            </span>
                          )}
                          {acc.must_change_password && (
                            <p className="mt-1 text-[10px] text-amber-700">Wajib ganti password saat login</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-slate-700">
                          <p className="font-semibold text-slate-900">{acc.nama_operator || '-'}</p>
                          <p className="font-mono text-[11px] text-slate-500">{acc.wa_operator || '-'}</p>
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleLock(acc)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              acc.is_locked
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {acc.is_locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            {acc.is_locked ? 'Terkunci' : 'Terbuka'}
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleResetNpsn(acc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset ke NPSN
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditPwTarget(acc);
                                setCustomPw('');
                                setForceChangeOnLogin(false);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Ganti Password
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Modal Ganti Password Custom oleh Admin */}
      {editPwTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <motion.form
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            onSubmit={handleSetCustomPassword}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Ganti Password: {editPwTarget.nama_pkbm}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password Baru (min. 5 karakter)</label>
              <input
                type="text"
                required
                minLength={5}
                value={customPw}
                onChange={(e) => setCustomPw(e.target.value)}
                placeholder="Ketik password baru..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-blue-600"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={forceChangeOnLogin}
                onChange={(e) => setForceChangeOnLogin(e.target.checked)}
              />
              Minta PKBM mengganti password ini lagi saat login berikutnya
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPwTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Simpan Password Baru
              </button>
            </div>
          </motion.form>
        </div>
      )}
      <JemprotFooter />
    </div>
  );
}
