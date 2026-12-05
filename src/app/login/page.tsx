'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Building2, ShieldCheck, Lock, User, ArrowRight, AlertCircle, Sparkles } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<'PKBM' | 'ADMIN'>('PKBM');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login gagal.');
        return;
      }
      router.push(data.redirectTo || (role === 'ADMIN' ? '/admin' : '/pkbm'));
      router.refresh();
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-4 py-10">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
        {/* Kiri: Penjelasan Sistem */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-white lg:col-span-6 space-y-5"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-200">
            <Sparkles className="h-3.5 w-3.5" />
            Sistem Verifikasi & Validasi BOSP Kesetaraan
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Verval Data Siswa PKBM <span className="text-blue-400">Cepat, Rapi & Akurat</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Mendukung verifikasi 6 berkas wajib BOSP (Form Pendaftaran, KK, Akta, Ijazah, Buku Induk, dan Daftar Hadir) dengan Import Excel minimalis, Bulk Drag & Drop, deteksi foto buram, AI Gemini Flash, dan arsip otomatis Google Drive.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-200">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="font-semibold text-blue-300">Portal Operator PKBM</p>
              <p className="mt-1 text-slate-400">Import Excel 5 kolom, Bulk Drag & Drop, Toggle Buku Induk/Absen.</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="font-semibold text-emerald-300">Portal Admin Dinas</p>
              <p className="mt-1 text-slate-400">Split-Screen 6 Tab, Radar Anomali Lintas PKBM, Batch Magic Link & Berita Acara PDF.</p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <p className="font-semibold text-amber-300">Akun Demo Lokal (Siap Uji):</p>
            <ul className="mt-1 space-y-1 text-amber-100/90">
              <li>• <strong>PKBM:</strong> Username <code className="rounded bg-black/30 px-1.5 py-0.5">PKBM Harapan Bangsa</code> | Password awal (NPSN): <code className="rounded bg-black/30 px-1.5 py-0.5">P9980123</code></li>
              <li>• <strong>Admin Dinas:</strong> Username <code className="rounded bg-black/30 px-1.5 py-0.5">admin</code> | Password: <code className="rounded bg-black/30 px-1.5 py-0.5">adminbosp</code></li>
            </ul>
          </div>
        </motion.div>

        {/* Kanan: Form Login */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xl sm:p-8 lg:col-span-6"
        >
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setRole('PKBM');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                role === 'PKBM'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-4 w-4" />
              Operator PKBM
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('ADMIN');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                role === 'ADMIN'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Dinas
            </button>
          </div>

          <h2 className="text-xl font-bold text-slate-900">
            {role === 'PKBM' ? 'Masuk Portal PKBM' : 'Masuk Portal Admin / Verifikator Dinas'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {role === 'PKBM'
              ? 'Gunakan Nama PKBM sebagai username dan NPSN sebagai password pertama.'
              : 'Masuk menggunakan akun verifikator Dinas Pendidikan.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {role === 'PKBM' ? 'Nama PKBM (Username)' : 'Username Admin'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={role === 'PKBM' ? 'Contoh: PKBM Harapan Bangsa' : 'admin'}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {role === 'PKBM' ? 'Password (Default: NPSN)' : 'Password Admin'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
            >
              {loading ? 'Memverifikasi...' : 'Masuk Aplikasi'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
