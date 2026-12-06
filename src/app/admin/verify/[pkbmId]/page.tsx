'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Send,
  Sparkles,
  Copy,
  ExternalLink,
  Keyboard,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import {
  ALL_DOC_TYPES,
  DOC_META,
  type CollectiveDocument,
  type DocType,
  type PaketType,
  type Student,
  type StudentDocument,
  type SubstituteDocs,
} from '@/types/bosp';
import {
  findCollectiveDocForStudent,
  isIjazahRequired,
  validateNikWithBirthDate,
} from '@/lib/validators';
import { AdminNav } from '@/components/admin/AdminNav';
import { DocumentViewer } from '@/components/admin/DocumentViewer';
import { SplitScreenSkeleton } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { JemprotFooter } from '@/components/ui/JemprotFooter';

const PRESET_REJECTION_REASONS = [
  'Foto/scan terlalu buram, mohon foto ulang di tempat terang tanpa flash',
  'Dokumen terpotong, NIK / Nama tidak terbaca utuh',
  'Formulir pendaftaran belum ditandatangani siswa/wali',
  'Nama siswa belum terlihat di halaman Buku Induk / Daftar Hadir',
  'Berkas belum diunggah',
];

export default function SplitScreenVerifyPage({
  params,
}: {
  params: Promise<{ pkbmId: string }>;
}) {
  const { pkbmId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId');

  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState('');
  const [pkbm, setPkbm] = useState<{ id: string; nama_pkbm: string; npsn: string; wa_operator: string } | null>(null);
  const [minAttPct, setMinAttPct] = useState(50);
  const [activePeriod, setActivePeriod] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [studentDocs, setStudentDocs] = useState<StudentDocument[]>([]);
  const [collectiveDocs, setCollectiveDocs] = useState<CollectiveDocument[]>([]);

  const [filterPaket, setFilterPaket] = useState<PaketType | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<DocType>('KK');
  const [queueCollapsed, setQueueCollapsed] = useState(false);

  // Viewer controls
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Editable right-panel state
  const [subDocs, setSubDocs] = useState<SubstituteDocs>({});
  const [verifierNotes, setVerifierNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [toast, setToast] = useState('');

  // Modal Revisi & TMS
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [revDocSelection, setRevDocSelection] = useState<Record<string, string>>({});
  const [showTmsModal, setShowTmsModal] = useState(false);
  const [tmsReason, setTmsReason] = useState('');

  // Modal Batch Magic Link
  const [magicResult, setMagicResult] = useState<{
    magicUrl: string;
    waLink: string;
    studentCount: number;
  } | null>(null);

  const fetchPkbmData = useCallback(async () => {
    try {
      const res = await fetch(`/api/students?pkbmId=${encodeURIComponent(pkbmId)}`);
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = await res.json();
      setStorageMode(json.storageMode || '');
      setPkbm(json.pkbm);
      setMinAttPct(json.settings?.min_attendance_pct ?? 50);
      setActivePeriod(json.period || '');
      setStudents(json.students || []);
      setStudentDocs(json.student_documents || []);
      setCollectiveDocs(json.collective_documents || []);
    } finally {
      setLoading(false);
    }
  }, [pkbmId, router]);

  useEffect(() => {
    fetchPkbmData();
  }, [fetchPkbmData]);

  // Prioritaskan antrean: Anomali & READY_TO_VERIFY paling atas
  const orderedStudents = useMemo(() => {
    const filtered = students.filter((s) => {
      if (filterPaket !== 'ALL' && s.paket !== filterPaket) return false;
      if (filterStatus !== 'ALL' && s.bosp_status !== filterStatus) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const aScore =
        (a.anomaly_flags?.length ? 30 : 0) +
        (a.bosp_status === 'READY_TO_VERIFY' ? 20 : a.bosp_status === 'REVISION_REQUESTED' ? 10 : 0);
      const bScore =
        (b.anomaly_flags?.length ? 30 : 0) +
        (b.bosp_status === 'READY_TO_VERIFY' ? 20 : b.bosp_status === 'REVISION_REQUESTED' ? 10 : 0);
      return bScore - aScore;
    });
  }, [students, filterPaket, filterStatus]);

  useEffect(() => {
    if (orderedStudents.length === 0) return;
    if (initialStudentId && orderedStudents.some((s) => s.id === initialStudentId) && !selectedId) {
      setSelectedId(initialStudentId);
      return;
    }
    if (!selectedId || !orderedStudents.some((s) => s.id === selectedId)) {
      setSelectedId(orderedStudents[0].id);
    }
  }, [orderedStudents, initialStudentId, selectedId]);

  const currentIndex = orderedStudents.findIndex((s) => s.id === selectedId);
  const currentStudent = currentIndex >= 0 ? orderedStudents[currentIndex] : null;

  useEffect(() => {
    if (currentStudent) {
      setSubDocs(currentStudent.substitute_docs || {});
      setVerifierNotes(currentStudent.verifier_notes || '');
      setZoom(1);
      setRotation(0);
    }
  }, [currentStudent?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const moveStudent = useCallback(
    (delta: number) => {
      if (orderedStudents.length === 0) return;
      const nextIdx = Math.min(Math.max(currentIndex + delta, 0), orderedStudents.length - 1);
      setSelectedId(orderedStudents[nextIdx].id);
    },
    [currentIndex, orderedStudents]
  );

  const submitDecision = useCallback(
    async (
      status: 'VALID_BOSP' | 'REVISION_REQUESTED' | 'TMS_REJECTED',
      extra?: { notes?: string; rejectedDocs?: Array<{ docType: DocType; reason: string }> }
    ) => {
      if (!currentStudent) return;
      setSaving(true);
      try {
        const res = await fetch('/api/admin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: currentStudent.id,
            status,
            notes: extra?.notes ?? verifierNotes,
            substituteDocs: subDocs,
            rejectedDocs: extra?.rejectedDocs,
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          setToast(err.error || 'Gagal menyimpan keputusan.');
          return;
        }
        setToast(
          `${currentStudent.nama} → ${
            status === 'VALID_BOSP'
              ? 'VALID BOSP'
              : status === 'REVISION_REQUESTED'
                ? 'DITANDAI PERLU REVISI'
                : 'DITOLAK (TMS)'
          }`
        );
        setShowRevisionModal(false);
        setShowTmsModal(false);
        setRevDocSelection({});
        setTmsReason('');
        await fetchPkbmData();
        if (status === 'VALID_BOSP' && currentIndex < orderedStudents.length - 1) {
          setSelectedId(orderedStudents[currentIndex + 1].id);
        }
      } finally {
        setSaving(false);
      }
    },
    [currentStudent, verifierNotes, subDocs, fetchPkbmData, currentIndex, orderedStudents]
  );

  // Keyboard Shortcuts Kilat
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (showRevisionModal || showTmsModal || magicResult) return;

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (ALL_DOC_TYPES[idx]) setActiveTab(ALL_DOC_TYPES[idx]);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        submitDecision('VALID_BOSP');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setShowRevisionModal(true);
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        setShowTmsModal(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveStudent(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveStudent(-1);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(z + 0.25, 4));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(z - 0.25, 0.4));
      } else if (e.key === ' ') {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveStudent, submitDecision, showRevisionModal, showTmsModal, magicResult]);

  async function handleRunAiForStudent() {
    if (!currentStudent) return;
    setAiBusy(true);
    try {
      const res = await fetch('/api/ai/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pkbmId, studentIds: [currentStudent.id] }),
      });
      if (res.ok) {
        setToast(`AI selesai menganalisis 6 berkas milik ${currentStudent.nama}.`);
        await fetchPkbmData();
      }
    } finally {
      setAiBusy(false);
    }
  }

  async function handleGenerateMagicLink() {
    const res = await fetch('/api/revisions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pkbmId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(data.error || 'Belum ada siswa berstatus Perlu Revisi.');
      return;
    }
    setMagicResult({
      magicUrl: data.magicUrl,
      waLink: data.waLink,
      studentCount: data.studentCount,
    });
  }

  const activeIndividualDoc = currentStudent
    ? studentDocs.find((d) => d.student_id === currentStudent.id && d.doc_type === activeTab)
    : undefined;
  const activeCollectiveDoc =
    currentStudent && (activeTab === 'BUKU_INDUK' || activeTab === 'DAFTAR_HADIR')
      ? findCollectiveDocForStudent(currentStudent, activeTab, collectiveDocs)
      : undefined;

  const activeFileId = activeIndividualDoc?.gdrive_file_id || activeCollectiveDoc?.gdrive_file_id || '';
  const activeMime = activeIndividualDoc?.mime_type || activeCollectiveDoc?.mime_type || 'image/jpeg';
  const isCollectiveShown = !activeIndividualDoc?.gdrive_file_id && Boolean(activeCollectiveDoc?.gdrive_file_id);

  const nikCheck =
    currentStudent?.nik &&
    currentStudent?.tanggal_lahir &&
    (currentStudent.jenis_kelamin === 'L' || currentStudent.jenis_kelamin === 'P')
      ? validateNikWithBirthDate(currentStudent.nik, currentStudent.tanggal_lahir, currentStudent.jenis_kelamin)
      : null;

  const revisionCount = students.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <AdminNav storageMode={storageMode} activePeriod={activePeriod} />

      <div className="w-full flex-1 px-3 py-3 sm:px-5 space-y-2.5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Kembali
            </Link>
            <button
              type="button"
              onClick={() => setQueueCollapsed((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              title="Sembunyikan/tampilkan daftar antrean siswa untuk memperbesar area berkas"
            >
              {queueCollapsed ? (
                <>
                  <PanelLeftOpen className="h-3.5 w-3.5" /> Buka Daftar Siswa
                </>
              ) : (
                <>
                  <PanelLeftClose className="h-3.5 w-3.5" /> Lipat Daftar (Perluas Berkas)
                </>
              )}
            </button>
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                Verifikasi Split-Screen: {pkbm?.nama_pkbm || 'Memuat...'}
              </h1>
              <p className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500">
                <Keyboard className="h-3.5 w-3.5 text-blue-600" />
                Shortcut: <code>1-6</code> Tab • <code>A</code> Setujui • <code>R</code> Revisi •{' '}
                <code>X</code> TMS • <code>←/→</code> Siswa • <code>Space</code> Putar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateMagicLink}
            disabled={revisionCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-amber-700 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Kirim 1 Batch Magic Link Revisi ({revisionCount} siswa)
          </button>
        </div>

        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-900"
          >
            <span>{toast}</span>
            <button onClick={() => setToast('')}>✕</button>
          </motion.div>
        )}

        {loading ? (
          <SplitScreenSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* PANEL 1 (Kiri): Antrean Siswa Ramping / Bisa Dilipat */}
            {!queueCollapsed && (
              <div className="flex h-[56vh] lg:h-[calc(100vh-195px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
                <div className="space-y-1.5 border-b border-slate-200 p-2.5">
                  <select
                    value={filterPaket}
                    onChange={(e) => setFilterPaket(e.target.value as PaketType | 'ALL')}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium"
                  >
                    <option value="ALL">Semua Paket</option>
                    <option value="A">Paket A</option>
                    <option value="B">Paket B</option>
                    <option value="C">Paket C</option>
                  </select>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium"
                  >
                    <option value="ALL">Semua Status ({students.length})</option>
                    <option value="READY_TO_VERIFY">Siap Verval</option>
                    <option value="REVISION_REQUESTED">Perlu Revisi</option>
                    <option value="VALID_BOSP">Valid BOSP</option>
                    <option value="TMS_REJECTED">TMS</option>
                  </select>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                  {orderedStudents.map((s) => {
                    const selected = s.id === selectedId;
                    const hasAnomaly = (s.anomaly_flags || []).length > 0;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedId(s.id)}
                        className={`w-full px-3 py-2.5 text-left transition ${
                          selected ? 'bg-blue-50 border-l-4 border-l-blue-700' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-col gap-1">
                          <p className="text-xs font-bold text-slate-900 leading-snug">{s.nama}</p>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] text-slate-500">
                              P.{s.paket} • {s.tingkat}
                            </span>
                            <StatusBadge status={s.bosp_status} />
                          </div>
                        </div>
                        {hasAnomaly && (
                          <p className="mt-1 truncate text-[10px] font-semibold text-amber-700">
                            ⚠ {s.anomaly_flags[0]}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PANEL 2 (Tengah): Document Viewer Jauh Lebih Besar (6 atau 8 kolom saat daftar dilipat!) */}
            <div
              className={`flex h-[68vh] lg:h-[calc(100vh-195px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white ${
                queueCollapsed ? 'lg:col-span-8' : 'lg:col-span-6'
              }`}
            >
              {/* 6 Tabs */}
              <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2">
                {ALL_DOC_TYPES.map((dt) => {
                  const m = DOC_META[dt];
                  const active = activeTab === dt;
                  const indiv = currentStudent
                    ? studentDocs.find((d) => d.student_id === currentStudent.id && d.doc_type === dt)
                    : undefined;
                  const col =
                    currentStudent && (dt === 'BUKU_INDUK' || dt === 'DAFTAR_HADIR')
                      ? findCollectiveDocForStudent(currentStudent, dt, collectiveDocs)
                      : undefined;
                  const exists = Boolean(indiv?.gdrive_file_id || col?.gdrive_file_id);
                  const exempt =
                    currentStudent && dt === 'IJAZAH' && !isIjazahRequired(currentStudent.paket);

                  return (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => {
                        setActiveTab(dt);
                        setZoom(1);
                        setRotation(0);
                      }}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-blue-700 text-white shadow-2xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`text-[10px] ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                        [{m.shortcutKey}]
                      </span>
                      {m.shortLabel}
                      {exempt ? (
                        <span className="h-2 w-2 rounded-full bg-slate-300" title="Tidak wajib Paket A" />
                      ) : indiv?.verification_status === 'REJECTED' ? (
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                      ) : exists ? (
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-rose-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              <DocumentViewer
                fileId={activeFileId}
                mimeType={activeMime}
                docLabel={DOC_META[activeTab].label}
                isCollective={isCollectiveShown}
                isCombinedPdf={activeIndividualDoc?.upload_mode === 'PDF_GABUNGAN'}
                substituteLabel={activeIndividualDoc?.substitute_label}
                isExemptPaketA={
                  Boolean(currentStudent) &&
                  activeTab === 'IJAZAH' &&
                  !isIjazahRequired(currentStudent!.paket)
                }
                zoom={zoom}
                setZoom={setZoom}
                rotation={rotation}
                setRotation={setRotation}
              />
            </div>

            {/* PANEL 3 (Kanan): 4 Pilar BOSP & Keputusan Verval */}
            <div className="flex h-auto lg:h-[calc(100vh-195px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-4">
              {!currentStudent ? (
                <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
                  Pilih siswa di panel kiri untuk memulai verifikasi.
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900">{currentStudent.nama}</h2>
                          <StatusBadge status={currentStudent.bosp_status} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Paket {currentStudent.paket} • {currentStudent.tingkat}{' '}
                          {currentStudent.rombel ? `(${currentStudent.rombel})` : ''} • NISN:{' '}
                          {currentStudent.nisn || '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={aiBusy}
                        onClick={handleRunAiForStudent}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        {aiBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Cek AI
                      </button>
                    </div>

                    {(currentStudent.anomaly_flags?.length > 0 || (nikCheck && !nikCheck.valid)) && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                        <p className="font-bold">Temuan Guardrail &amp; AI:</p>
                        {nikCheck && !nikCheck.valid && <p>• {nikCheck.reason}</p>}
                        {currentStudent.anomaly_flags.map((f, i) => (
                          <p key={i}>• {f}</p>
                        ))}
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
                      <p className="font-bold text-slate-800">Data Kependudukan (Hasil Ekstraksi KK / Akta)</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-500">NIK (16 Digit)</span>
                          <p className="font-mono font-bold text-slate-900">
                            {currentStudent.nik || '-'}
                            {nikCheck?.valid && (
                              <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">✓ Valid</span>
                            )}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500">Nomor KK</span>
                          <p className="font-mono font-semibold text-slate-800">{currentStudent.no_kk || '-'}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500">TTL &amp; Gender</span>
                          <p className="font-semibold text-slate-800">
                            {currentStudent.tempat_lahir || '-'}, {currentStudent.tanggal_lahir || '-'} (
                            {currentStudent.jenis_kelamin || '-'})
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500">Nama Ibu Kandung</span>
                          <p className="font-semibold text-slate-800">{currentStudent.nama_ibu || '-'}</p>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-3 text-xs ${
                        currentStudent.attendance_pct !== null && currentStudent.attendance_pct < minAttPct
                          ? 'border-rose-200 bg-rose-50 text-rose-900'
                          : 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Keaktifan Belajar (Daftar Hadir)</span>
                        <span className="text-sm font-extrabold">
                          {currentStudent.attendance_pct !== null
                            ? `${currentStudent.attendance_pct}%`
                            : 'Belum dicek'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-80">
                        Ambang batas minimal BOSP: <strong>{minAttPct}%</strong>
                        {currentStudent.ai_result?.analisis_kehadiran?.periode_terbaca
                          ? ` • Periode: ${currentStudent.ai_result.analisis_kehadiran.periode_terbaca}`
                          : ''}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3 space-y-2 text-xs">
                      <p className="font-bold text-slate-800">Penanda Dokumen Pengganti Sah (Audit Khusus)</p>
                      <label className="flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(subDocs.skpi_ijazah)}
                          onChange={(e) => setSubDocs((prev) => ({ ...prev, skpi_ijazah: e.target.checked }))}
                        />
                        Pakai SKPI (Surat Keterangan Pengganti Ijazah)
                      </label>
                      <label className="flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(subDocs.suket_lahir_dewasa)}
                          onChange={(e) =>
                            setSubDocs((prev) => ({ ...prev, suket_lahir_dewasa: e.target.checked }))
                          }
                        />
                        Pakai KTP / Suket Lahir (Warga Belajar Dewasa tanpa Akta)
                      </label>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Catatan Verifikator Dinas (Audit Trail)
                      </label>
                      <textarea
                        rows={2}
                        value={verifierNotes}
                        onChange={(e) => setVerifierNotes(e.target.value)}
                        placeholder="Catatan tambahan (opsional)..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-slate-200 bg-slate-50 p-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => submitDecision('VALID_BOSP')}
                      className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Valid [A]
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setShowRevisionModal(true)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-amber-600 disabled:opacity-50"
                    >
                      <AlertTriangle className="h-4 w-4" />
                      Revisi [R]
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setShowTmsModal(true)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-rose-700 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      TMS [X]
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Tandai Berkas Revisi */}
      {showRevisionModal && currentStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Tandai Berkas Perlu Revisi — {currentStudent.nama}
            </h3>
            <p className="text-xs text-slate-500">
              Centang berkas yang buram/kurang beserta alasannya. Setelah selesai memeriksa PKBM ini, kirim 1 Batch Magic Link sekaligus.
            </p>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {ALL_DOC_TYPES.filter((dt) => !(dt === 'IJAZAH' && !isIjazahRequired(currentStudent.paket))).map(
                (dt) => {
                  const checked = revDocSelection[dt] !== undefined;
                  return (
                    <div key={dt} className="rounded-xl border border-slate-200 p-3 space-y-2">
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setRevDocSelection((p) => ({ ...p, [dt]: PRESET_REJECTION_REASONS[0] }));
                            } else {
                              setRevDocSelection((p) => {
                                const copy = { ...p };
                                delete copy[dt];
                                return copy;
                              });
                            }
                          }}
                        />
                        {DOC_META[dt].label}
                      </label>
                      {checked && (
                        <div className="space-y-1.5 pl-5">
                          <select
                            value={revDocSelection[dt]}
                            onChange={(e) => setRevDocSelection((p) => ({ ...p, [dt]: e.target.value }))}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          >
                            {PRESET_REJECTION_REASONS.map((reason) => (
                              <option key={reason} value={reason}>
                                {reason}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRevisionModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Object.keys(revDocSelection).length === 0 || saving}
                onClick={() =>
                  submitDecision('REVISION_REQUESTED', {
                    rejectedDocs: Object.entries(revDocSelection).map(([docType, reason]) => ({
                      docType: docType as DocType,
                      reason,
                    })),
                  })
                }
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Simpan Tanda Revisi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tolak / TMS */}
      {showTmsModal && currentStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-rose-800">
              Tolak / Tidak Memenuhi Syarat (TMS) — {currentStudent.nama}
            </h3>
            <textarea
              rows={3}
              required
              value={tmsReason}
              onChange={(e) => setTmsReason(e.target.value)}
              placeholder="Wajib isi alasan penolakan untuk lampiran Berita Acara & Audit..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTmsModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!tmsReason.trim() || saving}
                onClick={() => submitDecision('TMS_REJECTED', { notes: tmsReason.trim() })}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Konfirmasi TMS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hasil Batch Magic Link Revisi */}
      {magicResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              1 Batch Magic Link Revisi PKBM Siap Dikirim!
            </h3>
            <p className="text-xs text-slate-600">
              Mencakup <strong>{magicResult.studentCount} siswa</strong> yang berstatus Perlu Revisi di{' '}
              <strong>{pkbm?.nama_pkbm}</strong>. Berlaku otomatis 7 hari dan dilindungi cek NPSN.
            </p>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <code className="flex-1 truncate text-xs font-semibold text-blue-800">
                {magicResult.magicUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(magicResult.magicUrl);
                  setToast('Magic Link disalin ke clipboard.');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100"
              >
                <Copy className="h-3.5 w-3.5" /> Salin
              </button>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setMagicResult(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Tutup
              </button>
              <a
                href={magicResult.magicUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Uji Buka Link
              </a>
              <a
                href={magicResult.waLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" /> Kirim via WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      <JemprotFooter />
    </div>
  );
}
