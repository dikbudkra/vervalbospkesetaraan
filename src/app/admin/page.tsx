'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Users,
  Radar,
  Lock,
  Unlock,
  ArrowRight,
  Cpu,
  SlidersHorizontal,
  Plus,
  History,
} from 'lucide-react';
import { AdminNav } from '@/components/admin/AdminNav';
import { StatCardsSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { JemprotFooter } from '@/components/ui/JemprotFooter';

interface PkbmStatRow {
  id: string;
  nama_pkbm: string;
  npsn: string;
  kecamatan: string;
  wa_operator: string;
  is_locked: boolean;
  must_change_password: boolean;
  total: number;
  paketA: number;
  paketB: number;
  paketC: number;
  valid: number;
  revisi: number;
  tms: number;
  ready: number;
  draft: number;
  anomalyCount: number;
}

interface OverviewPayload {
  storageMode: string;
  activePeriod: string;
  settings: {
    min_attendance_pct: number;
    active_period: string;
    available_periods: string[];
  };
  keyPool: {
    mode: 'GEMINI' | 'SIMULATOR';
    model: string;
    keys: Array<{ id: string; label: string; status: string; cooldown_remaining_sec: number; usage_count: number }>;
  };
  totals: {
    totalPkbm: number;
    totalStudents: number;
    valid: number;
    revisi: number;
    tms: number;
    ready: number;
    draft: number;
    globalAnomaliesCount: number;
  };
  pkbmStats: PkbmStatRow[];
  recentLogs: Array<{
    id: string;
    student_id: string;
    verifier_username: string;
    prev_status: string;
    new_status: string;
    notes: string;
    created_at: string;
  }>;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [minAttInput, setMinAttInput] = useState(50);
  const [newPeriodInput, setNewPeriodInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState('');

  const loadOverview = useCallback(
    async (periodOverride?: string) => {
      try {
        const url = periodOverride
          ? `/api/admin/overview?period=${encodeURIComponent(periodOverride)}`
          : '/api/admin/overview';
        const res = await fetch(url);
        if (res.status === 401) {
          router.push('/login');
          return;
        }
        const json = (await res.json()) as OverviewPayload;
        setData(json);
        setMinAttInput(json.settings?.min_attendance_pct ?? 50);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleSaveSettings(payload: { min_attendance_pct?: number; active_period?: string; new_period?: string }) {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/overview', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setNewPeriodInput('');
        setToast('Pengaturan BOSP berhasil diperbarui.');
        await loadOverview(payload.new_period || payload.active_period);
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleLock(pkbmId: string, nama: string, currentLocked: boolean) {
    const ok = confirm(
      currentLocked
        ? `Buka kunci data ${nama}? Operator PKBM akan dapat mengunggah/mengubah berkas lagi.`
        : `Kunci (Finalisasi) data ${nama}? Setelah dikunci, Operator PKBM tidak dapat mengubah atau menghapus berkas.`
    );
    if (!ok) return;
    const res = await fetch('/api/pkbm/accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pkbmId, action: 'toggle_lock' }),
    });
    if (res.ok) {
      setToast(`${nama} berhasil ${currentLocked ? 'dibuka kuncinya' : 'dikunci (Finalisasi)'}.`);
      await loadOverview();
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AdminNav storageMode={data?.storageMode} activePeriod={data?.activePeriod} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
          >
            <span>{toast}</span>
            <button onClick={() => setToast('')}>✕</button>
          </motion.div>
        )}

        {loading || !data ? (
          <div className="space-y-6">
            <StatCardsSkeleton count={4} />
            <TableSkeleton rows={5} cols={7} />
          </div>
        ) : (
          <>
            {/* KPI Summary */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Total Siswa Usulan</span>
                  <Users className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">{data.totals.totalStudents}</p>
                <p className="mt-1 text-[11px] text-slate-400">dari {data.totals.totalPkbm} PKBM</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="text-xs font-medium">Valid BOSP</span>
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold text-emerald-800">{data.totals.valid}</p>
                <p className="mt-1 text-[11px] text-emerald-600">Sah &amp; layak BOSP</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="flex items-center justify-between text-amber-700">
                  <span className="text-xs font-medium">Perlu Revisi</span>
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold text-amber-800">{data.totals.revisi}</p>
                <p className="mt-1 text-[11px] text-amber-600">Menunggu perbaikan PKBM</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                <div className="flex items-center justify-between text-rose-700">
                  <span className="text-xs font-medium">TMS / Ditolak</span>
                  <XCircle className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold text-rose-800">{data.totals.tms}</p>
                <p className="mt-1 text-[11px] text-rose-600">Tidak memenuhi syarat</p>
              </div>
              <Link
                href="/admin/anomalies"
                className="rounded-xl border border-rose-300 bg-gradient-to-br from-rose-600 to-rose-700 p-4 text-white shadow-xs transition hover:brightness-105"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-100">Radar Anomali Lintas PKBM</span>
                  <Radar className="h-4 w-4" />
                </div>
                <p className="mt-2 text-2xl font-bold">{data.totals.globalAnomaliesCount}</p>
                <p className="mt-1 text-[11px] text-rose-100">NIK/NISN/Hash ganda → Klik cek</p>
              </Link>
            </div>

            {/* Pengaturan Multi-Periode, Ambang Batas Kehadiran & Monitor API Key Gemini */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800">
                  <SlidersHorizontal className="h-4 w-4 text-blue-700" />
                  Pengaturan Periode BOSP &amp; Ambang Batas Kehadiran
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Periode Aktif</label>
                    <select
                      value={data.settings.active_period}
                      onChange={(e) => handleSaveSettings({ active_period: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                    >
                      {data.settings.available_periods.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tambah Periode Baru</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newPeriodInput}
                        onChange={(e) => setNewPeriodInput(e.target.value)}
                        placeholder="2027_Tahap_2"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!newPeriodInput.trim() || savingSettings}
                        onClick={() => handleSaveSettings({ new_period: newPeriodInput })}
                        className="rounded-lg bg-slate-900 px-2.5 text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Minimal Kehadiran BOSP (%)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={minAttInput}
                        onChange={(e) => setMinAttInput(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={() => handleSaveSettings({ min_attendance_pct: minAttInput })}
                        className="rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 p-1 shadow-xs">
                      <img
                        src="/radit-logo.png"
                        alt="Logo R.A.D.I.T."
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold tracking-wide text-slate-900">
                        R.A.D.I.T. <span className="font-semibold text-blue-700">({data.keyPool.model})</span>
                      </p>
                      <p className="text-[10px] font-medium text-slate-500">
                        Robot Asisten Data dan Informasi Terpusat
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      data.keyPool.mode === 'GEMINI'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {data.keyPool.mode === 'GEMINI' ? 'LIVE ROTATION' : 'MODE SIMULASI'}
                  </span>
                </div>
                {data.keyPool.keys.length === 0 ? (
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Mesin R.A.D.I.T. berjalan pada Mode Simulasi. Tambahkan <code>GEMINI_API_KEYS</code> di Environment server untuk mengaktifkan AI 1 &amp; AI 2 secara penuh.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {data.keyPool.keys.map((k) => (
                      <div
                        key={k.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                      >
                        <span className="font-bold text-slate-900">{k.label}</span>
                        <span className="text-slate-300">•</span>
                        <span
                          className={
                            k.status === 'ACTIVE'
                              ? 'font-bold text-emerald-700'
                              : 'font-bold text-amber-700'
                          }
                        >
                          {k.status}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="font-semibold text-slate-600">Hit: {k.usage_count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tabel Progres PKBM */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Daftar PKBM &amp; Antrean Verifikasi BOSP</h2>
                  <p className="text-xs text-slate-500">Klik Verifikasi Split-Screen untuk memeriksa 6 berkas siswa PKBM.</p>
                </div>
                <Link
                  href="/admin/accounts"
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  + Tambah / Kelola PKBM
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Lembaga PKBM</th>
                      <th className="px-3 py-3 text-center">Paket A / B / C</th>
                      <th className="px-3 py-3 text-center">Siap Verval</th>
                      <th className="px-3 py-3 text-center">Anomali</th>
                      <th className="px-3 py-3 text-center">Valid</th>
                      <th className="px-3 py-3 text-center">Revisi</th>
                      <th className="px-3 py-3 text-center">TMS</th>
                      <th className="px-5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.pkbmStats.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-slate-900">{p.nama_pkbm}</p>
                            {p.is_locked && (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                <Lock className="h-2.5 w-2.5" /> FINAL
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            NPSN: {p.npsn} • Kec. {p.kecamatan || '-'} • Total: <strong>{p.total}</strong> siswa
                          </p>
                        </td>
                        <td className="px-3 py-3.5 text-center font-mono text-slate-700">
                          {p.paketA} / {p.paketB} / {p.paketC}
                        </td>
                        <td className="px-3 py-3.5 text-center font-semibold text-indigo-700">{p.ready}</td>
                        <td className="px-3 py-3.5 text-center">
                          {p.anomalyCount > 0 ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                              {p.anomalyCount}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center font-bold text-emerald-700">{p.valid}</td>
                        <td className="px-3 py-3.5 text-center font-bold text-amber-700">{p.revisi}</td>
                        <td className="px-3 py-3.5 text-center font-bold text-rose-700">{p.tms}</td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleLock(p.id, p.nama_pkbm, p.is_locked)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                                p.is_locked
                                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                              title={p.is_locked ? 'Buka Kunci PKBM' : 'Kunci Finalisasi PKBM'}
                            >
                              {p.is_locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                              {p.is_locked ? 'Buka' : 'Kunci'}
                            </button>
                            <Link
                              href={`/admin/verify/${p.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800"
                            >
                              Verval Split-Screen
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audit Trail Terbaru */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800">
                <History className="h-4 w-4 text-slate-600" />
                Audit Trail Keputusan Verifikator Terbaru
              </div>
              {data.recentLogs.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada aktivitas verifikasi tercatat pada periode ini.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.recentLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <span className="font-bold text-slate-800">{log.verifier_username}</span> mengubah siswa{' '}
                        <code className="rounded bg-slate-100 px-1 py-0.5">{log.student_id}</code>:{' '}
                        <span className="text-slate-500">{log.prev_status}</span> →{' '}
                        <span className="font-semibold text-blue-700">{log.new_status}</span>
                        {log.notes && <span className="ml-2 text-slate-500">({log.notes})</span>}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </main>
      <JemprotFooter />
    </div>
  );
}
