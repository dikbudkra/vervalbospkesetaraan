'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Users,
  User,
  Trash2,
  Loader2,
  FileStack,
} from 'lucide-react';
import {
  ALL_DOC_TYPES,
  DOC_META,
  type DocType,
  type PaketType,
  type Student,
  type UploadMode,
} from '@/types/bosp';
import { smartMatchFilename } from '@/lib/validators';
import {
  mergeMultipleFilesToPdf,
  processSingleDocumentFile,
  type ImageQualityReport,
} from '@/lib/image-processor';

interface QueuedBulkItem {
  id: string;
  file: File;
  studentId: string;
  matchedBy: string;
  confidence: 'HIGH' | 'MEDIUM' | 'NONE';
  quality?: ImageQualityReport;
  status: 'READY' | 'UPLOADING' | 'DONE' | 'ERROR';
  errorMsg?: string;
}

export function BulkUploadPanel({
  students,
  isLocked,
  onUploadComplete,
}: {
  students: Student[];
  isLocked: boolean;
  onUploadComplete: () => void;
}) {
  const [selectedDocType, setSelectedDocType] = useState<DocType>('KK');
  const [uploadMode, setUploadMode] = useState<UploadMode>('PER_SISWA');
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [queue, setQueue] = useState<QueuedBulkItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState('');

  // State khusus mode Kolektif (Buku Induk / Daftar Hadir)
  const [colPaket, setColPaket] = useState<PaketType | 'SEMUA'>('SEMUA');
  const [colTingkat, setColTingkat] = useState('SEMUA');
  const [colRombel, setColRombel] = useState('');
  const [colPeriodeAbsen, setColPeriodeAbsen] = useState('Juli - Desember 2026');
  const [colFiles, setColFiles] = useState<File[]>([]);
  const [colMsg, setColMsg] = useState('');

  const meta = DOC_META[selectedDocType];
  const supportsCollective = meta.supportsCollective;
  const effectiveMode: UploadMode = supportsCollective ? uploadMode : 'PER_SISWA';

  const uniqueTingkats = Array.from(new Set(students.map((s) => s.tingkat).filter(Boolean)));

  async function handleFilesDropped(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);

    if (effectiveMode === 'KOLEKTIF') {
      setColFiles((prev) => [...prev, ...arr]);
      setColMsg('');
      return;
    }

    const newItems: QueuedBulkItem[] = [];
    for (const file of arr) {
      const match = smartMatchFilename(file.name, students);
      let quality: ImageQualityReport | undefined;
      if (file.type.startsWith('image/')) {
        try {
          const check = await processSingleDocumentFile(file, { autoEnhance });
          quality = check.quality;
        } catch {
          // Abaikan error analisis
        }
      }
      newItems.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        studentId: match.studentId || '',
        matchedBy: match.matchedBy,
        confidence: match.confidence,
        quality,
        status: 'READY',
      });
    }
    setQueue((prev) => [...prev, ...newItems]);
  }

  async function handleStartBulkUpload() {
    const targets = queue.filter((q) => q.studentId && q.status !== 'DONE');
    if (targets.length === 0) return;
    setUploading(true);

    // Kirim bertahap (antrean 2 file sekaligus agar GAS tidak kena limit/timeout)
    const BATCH_SIZE = 2;
    let doneCount = 0;

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const slice = targets.slice(i, i + BATCH_SIZE);
      setProgressText(`Mengunggah ${doneCount + 1}–${Math.min(doneCount + slice.length, targets.length)} dari ${targets.length} berkas (Antrean Aman GAS)...`);

      await Promise.all(
        slice.map(async (item) => {
          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'UPLOADING' } : q)));
          try {
            const processed = await processSingleDocumentFile(item.file, { autoEnhance });
            const res = await fetch('/api/documents/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uploadMode: 'PER_SISWA',
                docType: selectedDocType,
                studentId: item.studentId,
                fileName: processed.fileName,
                mimeType: processed.mimeType,
                base64: processed.base64,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Gagal upload');
            setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'DONE' } : q)));
          } catch (err) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? { ...q, status: 'ERROR', errorMsg: err instanceof Error ? err.message : 'Gagal' }
                  : q
              )
            );
          } finally {
            doneCount += 1;
          }
        })
      );
    }

    setUploading(false);
    setProgressText(`Selesai memproses ${targets.length} berkas.`);
    onUploadComplete();
  }

  async function handleUploadCollective() {
    if (colFiles.length === 0) return;
    setUploading(true);
    setColMsg('Mengompresi & menggabungkan file menjadi 1 PDF...');
    try {
      const processed = await mergeMultipleFilesToPdf(
        colFiles,
        `${meta.filePrefix}_Kolektif_${colPaket}_${colTingkat}.pdf`,
        { autoEnhance }
      );
      setColMsg('Mengirim berkas kolektif ke server/Google Drive...');
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadMode: 'KOLEKTIF',
          docType: selectedDocType,
          paket: colPaket,
          tingkat: colTingkat,
          rombel: colRombel,
          periodeAbsen: colPeriodeAbsen,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          base64: processed.base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal upload kolektif');
      setColFiles([]);
      setColMsg(`Berhasil! Berkas kolektif "${processed.fileName}" otomatis tertaut ke siswa target.`);
      onUploadComplete();
    } catch (err) {
      setColMsg(`Gagal: ${err instanceof Error ? err.message : 'Error upload'}`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
    >
      {/* 1. Pilih Kategori Berkas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Upload Massal Berkas (Bulk Drag &amp; Drop + Auto-Matching)</h3>
          <p className="text-xs text-slate-500">
            Pilih jenis berkas, lalu tarik banyak file sekaligus. Gambar dikompresi, dicek buram, &amp; dikirim bertahap.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={autoEnhance}
            onChange={(e) => setAutoEnhance(e.target.checked)}
            className="rounded border-slate-300 text-blue-700"
          />
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          Auto-Enhance Kontras (FC Buram)
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {ALL_DOC_TYPES.map((dt) => {
          const m = DOC_META[dt];
          const active = selectedDocType === dt;
          return (
            <button
              key={dt}
              type="button"
              onClick={() => {
                setSelectedDocType(dt);
                if (!m.supportsCollective) setUploadMode('PER_SISWA');
              }}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/50'
              }`}
            >
              {m.shortLabel}
              {m.supportsCollective && (
                <span className={`ml-1.5 rounded px-1 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  Toggle
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 2. Toggle Per Siswa vs Kolektif (Khusus Buku Induk & Daftar Hadir) */}
      {supportsCollective && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
          <div className="text-xs text-indigo-950">
            <p className="font-bold">Mode Upload {meta.label}:</p>
            <p className="text-indigo-700">
              Pilih <strong>Per Siswa</strong> jika difoto satu per satu per anak, atau <strong>1 File untuk Rombel/Semua</strong> jika berupa PDF/foto buku kolektif.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-indigo-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setUploadMode('PER_SISWA')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                uploadMode === 'PER_SISWA' ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Per Siswa
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('KOLEKTIF')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                uploadMode === 'KOLEKTIF' ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              1 File untuk Rombel / Semua
            </button>
          </div>
        </div>
      )}

      {/* 3A. Panel Kolektif */}
      {effectiveMode === 'KOLEKTIF' ? (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Target Paket</label>
              <select
                value={colPaket}
                onChange={(e) => setColPaket(e.target.value as PaketType | 'SEMUA')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="SEMUA">Semua Paket (A, B, C)</option>
                <option value="A">Paket A</option>
                <option value="B">Paket B</option>
                <option value="C">Paket C</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Target Tingkat</label>
              <select
                value={colTingkat}
                onChange={(e) => setColTingkat(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="SEMUA">Semua Tingkat</option>
                {uniqueTingkats.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Rombel (Opsional)</label>
              <input
                type="text"
                value={colRombel}
                onChange={(e) => setColRombel(e.target.value)}
                placeholder="Kosongkan = semua rombel"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Periode / Keterangan</label>
              <input
                type="text"
                value={colPeriodeAbsen}
                onChange={(e) => setColPeriodeAbsen(e.target.value)}
                placeholder="Juli - Desember 2026"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesDropped(e.dataTransfer.files);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-300 bg-white px-6 py-7 text-center transition hover:border-indigo-500"
          >
            <FileStack className="mb-2 h-8 w-8 text-indigo-500" />
            <span className="text-sm font-semibold text-slate-800">
              Tarik 1 File PDF atau Banyak Foto Halaman {meta.label} ke Sini
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Jika memilih lebih dari 1 foto, browser otomatis menggabungkannya jadi 1 PDF rapi di folder 00_Kolektif_Rombel.
            </span>
            <input
              type="file"
              multiple
              disabled={isLocked}
              accept="image/*,application/pdf"
              onChange={(e) => handleFilesDropped(e.target.files)}
              className="hidden"
            />
          </label>

          {colFiles.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="text-xs text-slate-700">
                <strong>{colFiles.length} file</strong> siap digabung &amp; ditautkan ({colFiles.map((f) => f.name).join(', ').slice(0, 80)})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setColFiles([])}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Bersihkan
                </button>
                <button
                  type="button"
                  disabled={uploading || isLocked}
                  onClick={handleUploadCollective}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                >
                  {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Upload Kolektif
                </button>
              </div>
            </div>
          )}

          {colMsg && <p className="text-xs font-medium text-indigo-800">{colMsg}</p>}
        </div>
      ) : (
        /* 3B. Panel Per Siswa (Bulk Drag & Drop + Auto-Matching) */
        <div className="space-y-4">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesDropped(e.dataTransfer.files);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-7 text-center transition hover:border-blue-500 hover:bg-blue-50/40"
          >
            <UploadCloud className="mb-2 h-8 w-8 text-blue-600" />
            <span className="text-sm font-semibold text-slate-800">
              Tarik &amp; Lepas Banyak File {meta.label} di Sini (atau Klik Pilih File)
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Beri nama file mengandung NISN atau Nama Siswa (contoh: <code>Budi_Santoso_KK.jpg</code>) agar cocok otomatis. Foto buram/gelap langsung dideteksi sebelum kirim.
            </span>
            <input
              type="file"
              multiple
              disabled={isLocked}
              accept="image/*,application/pdf"
              onChange={(e) => handleFilesDropped(e.target.files)}
              className="hidden"
            />
          </label>

          {queue.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  Antrean Auto-Matching ({queue.filter((q) => q.studentId).length}/{queue.length} file sudah cocok ke siswa)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    Hapus Antrean
                  </button>
                  <button
                    type="button"
                    disabled={uploading || isLocked || queue.filter((q) => q.studentId && q.status !== 'DONE').length === 0}
                    onClick={handleStartBulkUpload}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Upload Semua yang Cocok
                  </button>
                </div>
              </div>

              {progressText && <p className="text-xs font-medium text-blue-700">{progressText}</p>}

              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2">Nama File</th>
                      <th className="px-3 py-2">Cek Kualitas / Buram</th>
                      <th className="px-3 py-2">Pasangan Siswa (Auto-Match)</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queue.map((item) => (
                      <tr key={item.id} className="bg-white">
                        <td className="px-3 py-2 font-medium text-slate-800">{item.file.name}</td>
                        <td className="px-3 py-2">
                          {item.quality?.warnings && item.quality.warnings.length > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {item.quality.warnings[0]}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Tajam &amp; Terang
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={item.studentId}
                            onChange={(e) =>
                              setQueue((prev) =>
                                prev.map((q) => (q.id === item.id ? { ...q, studentId: e.target.value } : q))
                              )
                            }
                            className={`w-full rounded-lg border px-2 py-1 text-xs ${
                              item.studentId ? 'border-emerald-300 bg-emerald-50/40' : 'border-amber-300 bg-amber-50'
                            }`}
                          >
                            <option value="">-- Pilih Siswa Manual --</option>
                            {students.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.nama} (Paket {s.paket} - {s.tingkat})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          {item.status === 'DONE' && <span className="font-semibold text-emerald-700">Terkirim</span>}
                          {item.status === 'UPLOADING' && <span className="text-blue-600">Mengirim...</span>}
                          {item.status === 'READY' && <span className="text-slate-500">Siap</span>}
                          {item.status === 'ERROR' && <span className="text-rose-600">{item.errorMsg}</span>}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
