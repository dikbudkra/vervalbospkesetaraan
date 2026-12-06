'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Building2,
  ShieldCheck,
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  FileCheck2,
} from 'lucide-react';
import { JemprotFooter, LOGO_KARANGANYAR_URL } from '@/components/ui/JemprotFooter';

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
    <div
      className="flex min-h-screen flex-col justify-between bg-slate-950 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900"
      style={{ backgroundImage: 'radial-gradient(ellipse at top left, #1e3a8a 0%, #0f172a 48%, #020617 100%)' }}
    >
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Kiri: Identitas Resmi Bidang PAUD & DIKMAS Kab. Karanganyar */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-5 text-white lg:col-span-6"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 p-2 shadow-lg backdrop-blur-xs">
                <img
                  src={LOGO_KARANGANYAR_URL}
                  alt="Logo Kabupaten Karanganyar"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                  Pemerintah Kabupaten Karanganyar
                </p>
                <p className="text-sm font-bold text-white">
                  Dinas Pendidikan dan Kebudayaan
                </p>
                <span className="mt-0.5 inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
                  Bidang PAUD &amp; DIKMAS
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Verval BOSP Kesetaraan{' '}
                <span className="bg-gradient-to-r from-sky-300 to-emerald-300 bg-clip-text text-transparent">
                  PKBM
                </span>
              </h1>
              <p className="text-sm leading-relaxed text-slate-300">
                Sistem Verifikasi &amp; Validasi Data Peserta Didik PKBM (Paket A, B, C) untuk memastikan keabsahan identitas, jenjang, registrasi Buku Induk, dan keaktifan belajar.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs">
                <div className="flex items-center gap-2 font-bold text-sky-300">
                  <FileCheck2 className="h-4 w-4" /> 6 Berkas Wajib BOSP
                </div>
                <p className="mt-1 text-slate-300/90 leading-relaxed">
                  Form Pendaftaran, KK, Akta, Ijazah, Buku Induk &amp; Daftar Hadir (Toggle Per Siswa / Kolektif).
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> AI &amp; Audit Terpadu
                </div>
                <p className="mt-1 text-slate-300/90 leading-relaxed">
                  Import Excel minimalis, Bulk Drag &amp; Drop, Radar Anomali Lintas PKBM &amp; Berita Acara PDF.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              <p className="font-semibold text-amber-300">Panduan Login Awal:</p>
              <ul className="mt-1 space-y-1 text-amber-100/90">
                <li>
                  • <strong>Operator PKBM:</strong> Username = <code className="rounded bg-black/30 px-1.5 py-0.5">Nama PKBM</code> | Password awal = <code className="rounded bg-black/30 px-1.5 py-0.5">NPSN</code>
                </li>
                <li>
                  • <strong>Contoh Akun Uji:</strong> <code className="rounded bg-black/30 px-1.5 py-0.5">PKBM Harapan Bangsa</code> / <code className="rounded bg-black/30 px-1.5 py-0.5">P9980123</code>
                </li>
              </ul>
            </div>
          </motion.div>

          {/* Kanan: Card Form Login */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl border border-white/15 bg-white p-6 shadow-2xl sm:p-8 lg:col-span-6"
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
              {role === 'PKBM' ? 'Masuk Portal PKBM' : 'Masuk Verifikator PAUD & DIKMAS'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {role === 'PKBM'
                ? 'Gunakan Nama PKBM sebagai username dan NPSN sebagai password pertama.'
                : 'Masuk menggunakan akun Admin / Verifikator Dinas Pendidikan.'}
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
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 py-3 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? 'Memverifikasi...' : 'Masuk Aplikasi'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        </div>
      </div>

      <JemprotFooter dark />
    </div>
  );
}
