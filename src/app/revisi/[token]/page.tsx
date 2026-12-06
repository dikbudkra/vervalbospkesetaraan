'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  AlertTriangle,
  UploadCloud,
  Camera,
  CheckCircle2,
  Eye,
  Clock,
  Loader2,
  Send,
  Lock,
} from 'lucide-react';
import { DOC_META, type DocType, type Student, type StudentDocument } from '@/types/bosp';
import { mergeMultipleFilesToPdf, processSingleDocumentFile } from '@/lib/image-processor';
import { smartMatchFilename } from '@/lib/validators';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { JemprotFooter, LOGO_KARANGANYAR_URL } from '@/components/ui/JemprotFooter';

interface RevisionItem {
  student: Student;
  rejectedDocs: StudentDocument[];
  allDocs: StudentDocument[];
}

export default function MagicLinkRevisionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pkbmName, setPkbmName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isExpired, setIsExpired] = useState(false);
  const [isPkbmLocked, setIsPkbmLocked] = useState(false);

  const [unlocked, setUnlocked] = useState(false);
  const [npsnInput, setNpsnInput] = useState('');
  const [verifiedNpsn, setVerifiedNpsn] = useState('');

  const [items, setItems] = useState<RevisionItem[]>([]);
  const [filterDoc, setFilterDoc] = useState<DocType | 'ALL'>('ALL');
  const [filterPaket, setFilterPaket] = useState('ALL');

  const [busyKey, setBusyKey] = useState('');
  const [bulkMsg, setBulkMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [preview, setPreview] = useState<{ url: string; title: string; mime: string } | null>(null);

  const fetchBatch = useCallback(
    async (npsn?: string) => {
      setLoading(true);
      setError('');
      try {
        const url = npsn
          ? `/api/revisions/${token}?npsn=${encodeURIComponent(npsn)}`
          : `/api/revisions/${token}`;
        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Tautan tidak valid.');
          return;
        }
        if (data.lockedByNpsn) {
          setPkbmName(data.pkbmName);
          setExpiresAt(data.expiresAt);
          setIsExpired(data.isExpired);
          setIsPkbmLocked(data.isPkbmLocked);
          setUnlocked(false);
        } else {
          setPkbmName(data.pkbm?.nama_pkbm || '');
          setExpiresAt(data.batch?.expires_at || '');
          setIsPkbmLocked(Boolean(data.isPkbmLocked));
          setItems(data.items || []);
          setUnlocked(true);
          if (npsn) setVerifiedNpsn(npsn);
        }
      } catch {
        setError('Gagal memuat halaman revisi.');
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    fetchBatch();
  }, [fetchBatch]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!npsnInput.trim()) return;
    await fetchBatch(npsnInput.trim());
  }

  async function handleReplaceDoc(student: Student, docType: DocType, files: FileList | null) {
    if (!files || files.length === 0) return;
    const key = `${student.id}-${docType}`;
    setBusyKey(key);
    setBulkMsg('');
    try {
      const processed = await mergeMultipleFilesToPdf(
        Array.from(files),
        `${DOC_META[docType].filePrefix}.pdf`,
        { autoEnhance: true }
      );
      if (processed.quality?.warnings && processed.quality.warnings.length > 0) {
        const proceed = confirm(
          `Peringatan Kualitas Foto:\n- ${processed.quality.warnings.join('\n- ')}\n\nTetap unggah file ini? (Disarankan Batal lalu foto ulang di tempat terang)`
        );
        if (!proceed) {
          setBusyKey('');
          return;
        }
      }

      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadMode: 'PER_SISWA',
          docType,
          studentId: student.id,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          base64: processed.base64,
          revisionToken: token,
          revisionNpsn: verifiedNpsn,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengganti berkas.');
      setBulkMsg(`Berhasil mengganti ${DOC_META[docType].label} milik ${student.nama}.`);
      await fetchBatch(verifiedNpsn);
    } catch (err) {
      setBulkMsg(err instanceof Error ? err.message : 'Gagal mengganti berkas.');
    } finally {
      setBusyKey('');
    }
  }

  async function handleBulkRevisionDrop(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (filterDoc === 'ALL') {
      setBulkMsg('Pilih dulu Filter Jenis Berkas (misal: KK atau Akta) sebelum Bulk Drag & Drop revisi.');
      return;
    }

    const revisionStudents = items
      .filter((it) => it.rejectedDocs.some((d) => d.doc_type === filterDoc))
      .map((it) => it.student);

    setBusyKey('BULK');
    let replaced = 0;
    let unmatched = 0;

    for (const file of Array.from(files)) {
      const match = smartMatchFilename(file.name, revisionStudents);
      if (!match.studentId) {
        unmatched += 1;
        continue;
      }
      const processed = await processSingleDocumentFile(file, { autoEnhance: true });
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadMode: 'PER_SISWA',
          docType: filterDoc,
          studentId: match.studentId,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          base64: processed.base64,
          revisionToken: token,
          revisionNpsn: verifiedNpsn,
        }),
      });
      if (res.ok) replaced += 1;
    }

    setBusyKey('');
    setBulkMsg(
      `Bulk Revisi selesai: ${replaced} berkas ${DOC_META[filterDoc].shortLabel} berhasil diganti${
        unmatched ? `, ${unmatched} file tidak cocok namanya (silakan ganti manual di baris siswa)` : ''
      }.`
    );
    await fetchBatch(verifiedNpsn);
  }

  async function handleSubmitAll() {
    setBusyKey('SUBMIT');
    try {
      const res = await fetch(`/api/revisions/${token}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ npsn: verifiedNpsn, action: 'submit' }),
      });
      if (res.ok) {
        setSubmitted(true);
        setBulkMsg('Semua perbaikan telah dikirim ke Admin Dinas untuk diverifikasi ulang!');
      }
    } finally {
      setBusyKey('');
    }
  }

  // Hitung daftar flat berkas yang ditolak
  const flatRejected = items.flatMap((it) =>
    it.rejectedDocs
      .filter((d) => (filterDoc === 'ALL' ? true : d.doc_type === filterDoc))
      .filter(() => (filterPaket === 'ALL' ? true : it.student.paket === filterPaket))
      .map((doc) => ({ student: it.student, doc }))
  );

  if (loading && !unlocked) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8"
        >
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Batch Magic Link Revisi BOSP</h1>
          <p className="mt-1 text-xs text-slate-600">
            Lembaga: <strong>{pkbmName || 'PKBM'}</strong>
          </p>
          {expiresAt && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
              <Clock className="h-3.5 w-3.5" /> Berlaku hingga{' '}
              {new Date(expiresAt).toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          )}

          {isExpired ? (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              Tautan revisi ini sudah kedaluwarsa (&gt; 7 hari). Mohon hubungi Admin Dinas Pendidikan untuk memperpanjang tautan.
            </div>
          ) : (
            <form onSubmit={handleUnlock} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Verifikasi Keamanan: Masukkan NPSN PKBM Anda
                </label>
                <input
                  type="text"
                  required
                  value={npsnInput}
                  onChange={(e) => setNpsnInput(e.target.value)}
                  placeholder="Contoh: P9980123"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-700 py-3 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Buka Daftar Berkas Revisi
              </button>
            </form>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-slate-200 bg-white px-4 py-4 shadow-2xs">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_KARANGANYAR_URL}
              alt="Logo Kab. Karanganyar"
              className="h-10 w-10 rounded-lg border border-slate-200 bg-slate-50 p-1 object-contain"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                Portal Revisi Massal — Bidang PAUD &amp; DIKMAS Kab. Karanganyar
              </p>
              <h1 className="text-lg font-bold text-slate-900">{pkbmName}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isPkbmLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                <Lock className="h-3.5 w-3.5" /> PKBM Terkunci
              </span>
            )}
            <button
              type="button"
              disabled={busyKey === 'SUBMIT' || isPkbmLocked}
              onClick={handleSubmitAll}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              {busyKey === 'SUBMIT' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Kirim Semua Perbaikan ke Dinas
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        {bulkMsg && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
            {bulkMsg}
          </div>
        )}

        {submitted && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Perbaikan sudah dikirim! Admin Dinas akan memverifikasi ulang berkas pengganti Anda.
          </div>
        )}

        {/* Filter & Bulk Re-upload */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterDoc}
                onChange={(e) => setFilterDoc(e.target.value as DocType | 'ALL')}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">Semua Jenis Berkas Bermasalah</option>
                {Object.values(DOC_META).map((m) => (
                  <option key={m.code} value={m.code}>
                    Hanya {m.label}
                  </option>
                ))}
              </select>
              <select
                value={filterPaket}
                onChange={(e) => setFilterPaket(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">Semua Paket</option>
                <option value="A">Paket A</option>
                <option value="B">Paket B</option>
                <option value="C">Paket C</option>
              </select>
            </div>
            <span className="text-xs font-semibold text-amber-800">
              Sisa berkas perlu diganti: {flatRejected.length}
            </span>
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleBulkRevisionDrop(e.dataTransfer.files);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 px-5 py-6 text-center transition hover:border-amber-500"
          >
            <UploadCloud className="mb-1.5 h-7 w-7 text-amber-600" />
            <span className="text-xs font-bold text-slate-800">
              Upload Ulang Massal (Bulk Drag &amp; Drop Revisi)
            </span>
            <span className="mt-1 text-[11px] text-slate-600">
              Pilih filter jenis berkas di atas (misal &ldquo;Hanya Kartu Keluarga&rdquo;), lalu tarik semua file pengganti sekaligus — otomatis menimpa berkas buram sesuai nama/NISN siswa.
            </span>
            <input
              type="file"
              multiple
              disabled={isPkbmLocked}
              accept="image/*,application/pdf"
              onChange={(e) => handleBulkRevisionDrop(e.target.files)}
              className="hidden"
            />
          </label>
        </div>

        {/* Daftar Berkas Bermasalah */}
        {flatRejected.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="mt-3 text-sm font-bold text-slate-900">Semua Berkas pada Filter Ini Sudah Diperbaiki!</p>
            <p className="mt-1 text-xs text-slate-500">
              Klik tombol <strong>Kirim Semua Perbaikan ke Dinas</strong> di kanan atas agar masuk antrean verifikasi ulang.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {flatRejected.map(({ student, doc }) => {
              const key = `${student.id}-${doc.doc_type}`;
              const isBusy = busyKey === key;
              return (
                <motion.div
                  key={doc.id}
                  layout
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-white p-4 shadow-2xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{student.nama}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Paket {student.paket} • {student.tingkat}
                      </span>
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        {DOC_META[doc.doc_type].label}
                      </span>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Alasan Dinas: <strong>{doc.rejection_reason || 'Berkas kurang jelas / perlu unggah ulang.'}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {doc.gdrive_file_id && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({
                            url: `/api/files/${doc.gdrive_file_id}?revisionToken=${encodeURIComponent(token)}&npsn=${encodeURIComponent(verifiedNpsn)}`,
                            title: `Berkas Lama — ${DOC_META[doc.doc_type].label} (${student.nama})`,
                            mime: doc.mime_type || 'image/jpeg',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat Lama
                      </button>
                    )}

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800">
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                      {isBusy ? 'Mengunggah...' : 'Ganti File / Foto HP'}
                      <input
                        type="file"
                        multiple
                        disabled={isBusy || isPkbmLocked}
                        accept="image/*,application/pdf"
                        capture="environment"
                        onChange={(e) => handleReplaceDoc(student, doc.doc_type, e.target.files)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
          <div className="flex h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <p className="text-xs font-bold text-slate-900">{preview.title}</p>
              <button
                onClick={() => setPreview(null)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 bg-slate-900 p-3 flex items-center justify-center overflow-auto">
              {preview.mime === 'application/pdf' ? (
                <iframe src={preview.url} className="h-full w-full rounded bg-white" />
              ) : (
                <img src={preview.url} alt={preview.title} className="max-h-full max-w-full object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
      <JemprotFooter />
    </div>
  );
}
