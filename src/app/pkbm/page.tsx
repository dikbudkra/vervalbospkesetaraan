'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { motion } from 'framer-motion';
import {
  FileSpreadsheet,
  Sparkles,
  LogOut,
  Lock,
  KeyRound,
  Search,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Eye,
  Trash2,
  Loader2,
  FolderOpen,
  Settings,
  ChevronDown,
  Download,
  FolderUp,
} from 'lucide-react';
import {
  ALL_DOC_TYPES,
  DOC_META,
  type CollectiveDocument,
  type DocType,
  type PaketType,
  type Student,
  type StudentDocument,
} from '@/types/bosp';
import { findCollectiveDocForStudent, isIjazahRequired } from '@/lib/validators';
import { mergeMultipleFilesToPdf } from '@/lib/image-processor';
import { StatCardsSkeleton, TableSkeleton } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { JemprotFooter, LOGO_KARANGANYAR_URL } from '@/components/ui/JemprotFooter';
import { ExcelImportModal } from '@/components/pkbm/ExcelImportModal';
import { BulkUploadPanel } from '@/components/pkbm/BulkUploadPanel';
import { StudentAllDocsModal } from '@/components/pkbm/StudentAllDocsModal';

interface PkbmInfo {
  id: string;
  nama_pkbm: string;
  npsn: string;
  kecamatan: string;
  wa_operator: string;
  is_locked: boolean;
}

export default function PkbmDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [pkbm, setPkbm] = useState<PkbmInfo | null>(null);
  const [period, setPeriod] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [studentDocs, setStudentDocs] = useState<StudentDocument[]>([]);
  const [collectiveDocs, setCollectiveDocs] = useState<CollectiveDocument[]>([]);

  const [filterPaket, setFilterPaket] = useState<PaketType | 'ALL'>('ALL');
  const [filterTingkat, setFilterTingkat] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showBulkPanel, setShowBulkPanel] = useState(true);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);

  const [aiRunning, setAiRunning] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ current: number; total: number; currentName: string } | null>(null);
  const [toast, setToast] = useState('');

  // Modal upload satuan (mendukung multi-foto auto-PDF + Dokumen Pengganti Sah)
  const [singleTarget, setSingleTarget] = useState<{ student: Student; docType: DocType } | null>(null);
  const [allDocsStudent, setAllDocsStudent] = useState<Student | null>(null);
  const [singleSubLabel, setSingleSubLabel] = useState('');
  const [singleUploading, setSingleUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<{ url: string; title: string; mime: string } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      if (!meRes.ok) {
        router.push('/login');
        return;
      }
      const me = await meRes.json();
      if (me.session?.role === 'ADMIN') {
        router.push('/admin');
        return;
      }
      if (me.session?.mustChangePassword) {
        router.push('/pkbm/change-password');
        return;
      }

      const res = await fetch('/api/students');
      if (!res.ok) return;
      const data = await res.json();
      setPkbm(data.pkbm);
      setPeriod(data.period);
      setStudents(data.students || []);
      setStudentDocs(data.student_documents || []);
      setCollectiveDocs(data.collective_documents || []);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const tingkats = useMemo(
    () => Array.from(new Set(students.map((s) => s.tingkat).filter(Boolean))),
    [students]
  );

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (filterPaket !== 'ALL' && s.paket !== filterPaket) return false;
      if (filterTingkat !== 'ALL' && s.tingkat !== filterTingkat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !s.nama.toLowerCase().includes(q) &&
          !(s.nisn || '').includes(q) &&
          !(s.nik || '').includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [students, filterPaket, filterTingkat, search]);

  function handleDownloadTemplate() {
    const sample = [
      { Paket: 'A', Tingkat: 'Kelas 6', Rombel: 'A-6A', Nama: 'Contoh Siswa Paket A', NISN: '0139988771' },
      { Paket: 'B', Tingkat: 'Kelas 9', Rombel: 'B-9A', Nama: 'Contoh Siswa Paket B', NISN: '0091122334' },
      { Paket: 'C', Tingkat: 'Kelas 12', Rombel: 'C-12A', Nama: 'Contoh Siswa Paket C', NISN: '0064455667' },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [{ wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 28 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_Siswa_PKBM');
    XLSX.writeFile(wb, 'Template_Roster_Siswa_BOSP.xlsx');
  }

  async function handleRunAiVerification() {
    // Hemat token & anti-timeout: hanya proses siswa yang sudah punya minimal 1 berkas dan masih DRAFT / belum dicek
    const eligibleStudents = students.filter((st) => {
      const hasIndiv = studentDocs.some((d) => d.student_id === st.id && Boolean(d.gdrive_file_id));
      const hasCol =
        Boolean(findCollectiveDocForStudent(st, 'BUKU_INDUK', collectiveDocs)) ||
        Boolean(findCollectiveDocForStudent(st, 'DAFTAR_HADIR', collectiveDocs));
      if (!hasIndiv && !hasCol) return false;
      return st.bosp_status === 'DRAFT' || !st.ai_result;
    });

    if (eligibleStudents.length === 0) {
      setToast(
        'Belum ada siswa baru/berkas baru yang siap diajukan. Unggah berkas terlebih dahulu untuk siswa yang masih Draft.'
      );
      return;
    }

    setAiRunning(true);
    setToast('');
    let done = 0;

    try {
      for (let i = 0; i < eligibleStudents.length; i++) {
        const st = eligibleStudents[i];
        setAiProgress({ current: i + 1, total: eligibleStudents.length, currentName: st.nama });
        const res = await fetch('/api/ai/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentIds: [st.id] }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Gagal memproses R.A.D.I.T. untuk ${st.nama}`);
        done += 1;
      }

      setToast(
        `Pengajuan selesai! ${done} siswa telah dicek oleh R.A.D.I.T. dan masuk antrean verifikasi Bidang PUD DIKMAS.`
      );
      await fetchData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Gagal memproses pengajuan.');
    } finally {
      setAiRunning(false);
      setAiProgress(null);
    }
  }

  async function handleSingleFileUpload(files: FileList | null) {
    if (!singleTarget || !files || files.length === 0) return;
    setSingleUploading(true);
    try {
      const fileArr = Array.from(files);
      const meta = DOC_META[singleTarget.docType];
      const processed = await mergeMultipleFilesToPdf(fileArr, `${meta.filePrefix}.pdf`, {
        autoEnhance: true,
      });
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadMode: 'PER_SISWA',
          docType: singleTarget.docType,
          studentId: singleTarget.student.id,
          substituteLabel: singleSubLabel,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          base64: processed.base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah berkas');

      const warnText =
        processed.quality?.warnings && processed.quality.warnings.length > 0
          ? ` (Catatan kualitas: ${processed.quality.warnings[0]})`
          : '';
      setToast(
        `${meta.label} milik ${singleTarget.student.nama} berhasil diunggah${
          fileArr.length > 1 ? ` (${fileArr.length} foto digabung otomatis jadi 1 PDF)` : ''
        }${warnText}.`
      );
      setSingleTarget(null);
      setSingleSubLabel('');
      await fetchData();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Upload gagal.');
    } finally {
      setSingleUploading(false);
    }
  }

  async function handleDeleteStudent(id: string, nama: string) {
    if (!confirm(`Hapus siswa "${nama}" dari daftar?`)) return;
    const res = await fetch(`/api/students?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setToast(`Siswa ${nama} dihapus.`);
      fetchData();
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const stats = {
    total: students.length,
    valid: students.filter((s) => s.bosp_status === 'VALID_BOSP').length,
    revisi: students.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length,
    tms: students.filter((s) => s.bosp_status === 'TMS_REJECTED').length,
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-2xs backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5">
              <img
                src={LOGO_KARANGANYAR_URL}
                alt="Logo Kab. Karanganyar"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900">
                  {pkbm?.nama_pkbm || 'Portal Operator PKBM'}
                </h1>
                {pkbm?.is_locked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                    <Lock className="h-3 w-3" /> TERKUNCI (FINAL)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Sistem Verval BOSP Kesetaraan • Bidang PUD DIKMAS Kab. Karanganyar • NPSN: {pkbm?.npsn || '-'} • Periode:{' '}
                <strong>{period || '-'}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSettingsMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5 text-blue-700" />
                Pengaturan
                <ChevronDown className={`h-3.5 w-3.5 transition ${showSettingsMenu ? 'rotate-180' : ''}`} />
              </button>
              {showSettingsMenu && (
                <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-40">
                  <Link
                    href="/pkbm/change-password"
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    Ganti Password Akun
                  </Link>
                </div>
              )}
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {aiProgress && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
              <span>
                Memproses AI Gemini ({aiProgress.current} / {aiProgress.total} siswa): {aiProgress.currentName}
              </span>
              <span>{Math.round((aiProgress.current / aiProgress.total) * 100)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-200">
              <motion.div
                className="h-full bg-indigo-700"
                initial={{ width: 0 }}
                animate={{ width: `${(aiProgress.current / aiProgress.total) * 100}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>
          </motion.div>
        )}

        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900"
          >
            <span>{toast}</span>
            <button onClick={() => setToast('')} className="ml-4 font-bold text-blue-700">
              ✕
            </button>
          </motion.div>
        )}

        {loading ? (
          <div className="space-y-6">
            <StatCardsSkeleton count={4} />
            <TableSkeleton rows={6} cols={7} />
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Total Siswa Terdaftar</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  A: {students.filter((s) => s.paket === 'A').length} • B:{' '}
                  {students.filter((s) => s.paket === 'B').length} • C:{' '}
                  {students.filter((s) => s.paket === 'C').length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-xs font-medium text-emerald-700">Valid BOSP</p>
                <p className="mt-1 text-2xl font-bold text-emerald-800">{stats.valid}</p>
                <p className="mt-1 text-[11px] text-emerald-600">Disetujui Admin Dinas</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <p className="text-xs font-medium text-amber-700">Perlu Revisi</p>
                <p className="mt-1 text-2xl font-bold text-amber-800">{stats.revisi}</p>
                <p className="mt-1 text-[11px] text-amber-600">Segera ganti berkas buram/kurang</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                <p className="text-xs font-medium text-rose-700">TMS / Ditolak</p>
                <p className="mt-1 text-2xl font-bold text-rose-800">{stats.tms}</p>
                <p className="mt-1 text-[11px] text-rose-600">Tidak memenuhi syarat BOSP</p>
              </div>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <Download className="h-4 w-4" />
                  Download Template Excel
                </button>
                <button
                  type="button"
                  disabled={pkbm?.is_locked}
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Import Excel Siswa
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkPanel((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  <FolderOpen className="h-4 w-4 text-blue-600" />
                  {showBulkPanel ? 'Sembunyikan Panel Upload Massal' : 'Buka Panel Upload Massal & Kolektif'}
                </button>
              </div>

              <button
                type="button"
                disabled={aiRunning || students.length === 0 || pkbm?.is_locked}
                onClick={handleRunAiVerification}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
              >
                {aiRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {aiRunning ? 'R.A.D.I.T. Memeriksa Berkas...' : 'Ajukan Verifikasi (Cek R.A.D.I.T.)'}
              </button>
            </div>

            {/* Panel Bulk Upload & Toggle Kolektif */}
            {showBulkPanel && (
              <BulkUploadPanel
                students={students}
                isLocked={Boolean(pkbm?.is_locked)}
                onUploadComplete={fetchData}
              />
            )}

            {/* Daftar Berkas Kolektif Aktif */}
            {collectiveDocs.length > 0 && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <p className="mb-2 text-xs font-bold text-indigo-900">
                  Berkas Kolektif Rombel Terunggah ({collectiveDocs.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {collectiveDocs.map((cd) => (
                    <button
                      key={cd.id}
                      type="button"
                      onClick={() =>
                        setPreviewUrl({
                          url: `/api/files/${cd.gdrive_file_id}`,
                          title: `${DOC_META[cd.doc_type].label} Kolektif (Paket ${cd.paket} - ${cd.tingkat})`,
                          mime: cd.mime_type,
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {DOC_META[cd.doc_type].shortLabel} • Paket {cd.paket} ({cd.tingkat})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Filter & Tabel Siswa */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={filterPaket}
                    onChange={(e) => setFilterPaket(e.target.value as PaketType | 'ALL')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="ALL">Semua Paket</option>
                    <option value="A">Paket A</option>
                    <option value="B">Paket B</option>
                    <option value="C">Paket C</option>
                  </select>
                  <select
                    value={filterTingkat}
                    onChange={(e) => setFilterTingkat(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="ALL">Semua Tingkat</option>
                    {tingkats.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama / NISN / NIK..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Siswa &amp; Paket</th>
                      <th className="px-3 py-3">NIK (Ekstraksi KK)</th>
                      {ALL_DOC_TYPES.map((dt) => (
                        <th key={dt} className="px-2 py-3 text-center">
                          {DOC_META[dt].shortLabel}
                        </th>
                      ))}
                      <th className="px-3 py-3">Status BOSP</th>
                      <th className="px-3 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                          Belum ada data siswa. Klik <strong>Import Excel / Template</strong> untuk memulai.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">{s.nama}</p>
                            <p className="text-[11px] text-slate-500">
                              Paket {s.paket} • {s.tingkat} {s.rombel ? `(${s.rombel})` : ''} • NISN:{' '}
                              {s.nisn || '-'}
                            </p>
                          </td>
                          <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                            {s.nik || <span className="italic text-slate-400">Menunggu AI KK</span>}
                          </td>

                          {ALL_DOC_TYPES.map((dt) => {
                            const indiv = studentDocs.find(
                              (d) => d.student_id === s.id && d.doc_type === dt
                            );
                            const col =
                              dt === 'BUKU_INDUK' || dt === 'DAFTAR_HADIR'
                                ? findCollectiveDocForStudent(s, dt, collectiveDocs)
                                : undefined;

                            // Pengecualian Ijazah Paket A
                            if (dt === 'IJAZAH' && !isIjazahRequired(s.paket) && !indiv) {
                              return (
                                <td key={dt} className="px-2 py-3 text-center">
                                  <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                    Tdk Wajib
                                  </span>
                                </td>
                              );
                            }

                            const hasFile = Boolean(indiv?.gdrive_file_id || col?.gdrive_file_id);
                            const isRejected = indiv?.verification_status === 'REJECTED';

                            return (
                              <td key={dt} className="px-2 py-3 text-center">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={pkbm?.is_locked}
                                    onClick={() => setSingleTarget({ student: s, docType: dt })}
                                    title={
                                      isRejected
                                        ? `Ditolak: ${indiv?.rejection_reason}`
                                        : hasFile
                                          ? 'Klik untuk ganti berkas'
                                          : 'Klik untuk unggah berkas'
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                      isRejected
                                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                        : hasFile
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                          : 'border-slate-200 bg-white text-slate-500 hover:border-blue-400 hover:text-blue-700'
                                    }`}
                                  >
                                    {isRejected ? (
                                      <AlertTriangle className="h-3 w-3" />
                                    ) : hasFile ? (
                                      <CheckCircle2 className="h-3 w-3" />
                                    ) : (
                                      <Upload className="h-3 w-3" />
                                    )}
                                    {col && !indiv?.gdrive_file_id ? 'Kol' : hasFile ? 'Ada' : 'Up'}
                                  </button>
                                  {hasFile && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewUrl({
                                          url: `/api/files/${indiv?.gdrive_file_id || col?.gdrive_file_id}`,
                                          title: `${DOC_META[dt].label} — ${s.nama}`,
                                          mime: indiv?.mime_type || col?.mime_type || 'image/jpeg',
                                        })
                                      }
                                      className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                                      title="Lihat berkas (Private Proxy)"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          <td className="px-3 py-3">
                            <StatusBadge status={s.bosp_status} />
                            {s.anomaly_flags?.length > 0 && (
                              <p className="mt-1 max-w-[180px] truncate text-[10px] text-amber-700" title={s.anomaly_flags.join(' | ')}>
                                ⚠ {s.anomaly_flags[0]}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={pkbm?.is_locked}
                                onClick={() => setAllDocsStudent(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                                title="Upload semua berkas siswa ini (6 slot atau 1 PDF gabungan)"
                              >
                                <FolderUp className="h-3.5 w-3.5" />
                                Upload Semua
                              </button>
                              <button
                                type="button"
                                disabled={pkbm?.is_locked}
                                onClick={() => handleDeleteStudent(s.id, s.nama)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                                title="Hapus siswa"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Modal Upload Semua Berkas Per Siswa (6 Slot atau 1 PDF Gabungan) */}
      <StudentAllDocsModal
        student={allDocsStudent}
        onClose={() => setAllDocsStudent(null)}
        onSuccess={(msg) => {
          setToast(msg);
          fetchData();
        }}
      />

      {/* Modal Import Excel */}
      <ExcelImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImported={fetchData}
      />

      {/* Modal Upload Satuan / Multi-Foto Auto-PDF */}
      {singleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Upload {DOC_META[singleTarget.docType].label}
                </h3>
                <p className="text-xs text-slate-500">
                  Siswa: <strong>{singleTarget.student.nama}</strong> (Paket {singleTarget.student.paket} -{' '}
                  {singleTarget.student.tingkat})
                </p>
              </div>
              <button onClick={() => setSingleTarget(null)} className="text-slate-400 hover:text-slate-700">
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            {(singleTarget.docType === 'IJAZAH' || singleTarget.docType === 'AKTA') && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Dokumen Pengganti Sah (Opsional untuk Kasus Khusus)
                </label>
                <select
                  value={singleSubLabel}
                  onChange={(e) => setSingleSubLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Dokumen Asli / Standar</option>
                  {singleTarget.docType === 'IJAZAH' && (
                    <option value="SKPI (Surat Keterangan Pengganti Ijazah)">
                      SKPI (Surat Keterangan Pengganti Ijazah)
                    </option>
                  )}
                  {singleTarget.docType === 'AKTA' && (
                    <option value="KTP / Surat Keterangan Lahir (Warga Belajar Dewasa)">
                      KTP / Surat Keterangan Lahir (Warga Belajar Dewasa)
                    </option>
                  )}
                </select>
              </div>
            )}

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 px-4 py-7 text-center hover:border-blue-500">
              {singleUploading ? (
                <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
              ) : (
                <Upload className="h-7 w-7 text-blue-600" />
              )}
              <span className="mt-2 text-xs font-semibold text-slate-800">
                {singleUploading
                  ? 'Mengompresi & Mengunggah...'
                  : 'Pilih 1 File atau Banyak Foto Sekaligus (Auto-PDF)'}
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Bisa memilih 2–6 foto sekaligus (misal Form depan-belakang / Daftar Hadir beberapa bulan), otomatis digabung jadi 1 PDF.
              </span>
              <input
                type="file"
                multiple
                disabled={singleUploading}
                accept="image/*,application/pdf"
                onChange={(e) => handleSingleFileUpload(e.target.files)}
                className="hidden"
              />
            </label>
          </motion.div>
        </div>
      )}

      {/* Modal Preview Berkas (Private Proxy) */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <p className="text-sm font-bold text-slate-900">{previewUrl.title}</p>
              <button
                onClick={() => setPreviewUrl(null)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-900 p-4 flex items-center justify-center">
              {previewUrl.mime === 'application/pdf' ? (
                <iframe src={previewUrl.url} className="h-full w-full rounded-lg bg-white" />
              ) : (
                <img src={previewUrl.url} alt={previewUrl.title} className="max-h-full max-w-full rounded-lg object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
      <JemprotFooter />
    </div>
  );
}
