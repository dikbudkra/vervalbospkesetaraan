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
  Eye,
  EyeOff,
} from 'lucide-react';
import { JemprotFooter, LOGO_KARANGANYAR_URL } from '@/components/ui/JemprotFooter';

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<'PKBM' | 'ADMIN'>('PKBM');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      className="flex min-h-screen flex-col justify-between bg-slate-950"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at top left, #1e3a8a 0%, #0f172a 52%, #020617 100%)',
      }}
    >
      <div className="flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Kiri: Identitas Besar Kab. Karanganyar & Disdikbud */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-6 text-white lg:col-span-7"
          >
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 p-3 shadow-2xl ring-4 ring-sky-400/15 backdrop-blur-md sm:h-28 sm:w-28">
                <img
                  src={LOGO_KARANGANYAR_URL}
                  alt="Logo Pemerintah Kabupaten Karanganyar"
                  className="h-full w-full object-contain drop-shadow-md"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-300 sm:text-sm">
                  Pemerintah Kabupaten Karanganyar
                </p>
                <h2 className="text-xl font-extrabold leading-tight tracking-tight text-white sm:text-2xl">
                  Dinas Pendidikan dan Kebudayaan
                </h2>
                <div className="pt-0.5">
                  <span className="inline-flex items-center rounded-full border border-sky-400/40 bg-sky-500/20 px-3.5 py-1 text-xs font-bold tracking-wide text-sky-100 shadow-xs">
                    Bidang PAUD &amp; DIKMAS
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-5">
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Sistem Verval{' '}
                <span className="bg-gradient-to-r from-sky-300 to-emerald-300 bg-clip-text text-transparent">
                  BOSP Kesetaraan PKBM
                </span>
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                Verifikasi dan Validasi Data Peserta Didik Paket A, Paket B, dan Paket C untuk memastikan keabsahan identitas kependudukan, kesesuaian ijazah, registrasi Buku Induk, serta keaktifan belajar siswa.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur-xs">
                <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
                  <FileCheck2 className="h-4 w-4" /> 6 Berkas Wajib BOSP
                </div>
                <p className="mt-1.5 text-slate-300/90 leading-relaxed">
                  Form Pendaftaran, KK, Akta, Ijazah, Buku Induk &amp; Daftar Hadir (Toggle Per Siswa / Kolektif).
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur-xs">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> AI &amp; Audit Terpadu
                </div>
                <p className="mt-1.5 text-slate-300/90 leading-relaxed">
                  Import Excel 5 kolom, Bulk Drag &amp; Drop, Radar Anomali Lintas PKBM &amp; Berita Acara PDF.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100">
              <p className="font-bold text-amber-300">Panduan Login Awal Operator PKBM:</p>
              <p className="mt-1 text-amber-100/90">
                Username = <code className="rounded bg-black/35 px-1.5 py-0.5 font-semibold">Nama PKBM</code> • Password awal = <code className="rounded bg-black/35 px-1.5 py-0.5 font-semibold">NPSN</code> (Contoh: <code className="rounded bg-black/35 px-1.5 py-0.5">PKBM Harapan Bangsa</code> / <code className="rounded bg-black/35 px-1.5 py-0.5">P9980123</code>).
              </p>
            </div>
          </motion.div>

          {/* Kanan: Card Form Login */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="rounded-3xl border border-white/15 bg-white p-6 shadow-2xl sm:p-8 lg:col-span-5"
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

            <h3 className="text-xl font-bold text-slate-900">
              {role === 'PKBM' ? 'Masuk Portal PKBM' : 'Masuk Verifikator PAUD & DIKMAS'}
            </h3>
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
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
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
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title={showPassword ? 'Sembunyikan Password' : 'Lihat Password'}
                    aria-label={showPassword ? 'Sembunyikan Password' : 'Lihat Password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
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
