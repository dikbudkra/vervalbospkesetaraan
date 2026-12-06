'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Upload, FileStack, CheckCircle2, Loader2, Layers } from 'lucide-react';
import { ALL_DOC_TYPES, DOC_META, type DocType, type Student } from '@/types/bosp';
import { isIjazahRequired } from '@/lib/validators';
import { mergeMultipleFilesToPdf, processSingleDocumentFile } from '@/lib/image-processor';

export function StudentAllDocsModal({
  student,
  onClose,
  onSuccess,
}: {
  student: Student | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'TERPISAH' | 'PDF_GABUNGAN'>('TERPISAH');
  const [slotFiles, setSlotFiles] = useState<Partial<Record<DocType, File[]>>>({});
  const [combinedPdfFiles, setCombinedPdfFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  if (!student) return null;

  const targetStudent = student;

  async function handleUploadTerpisah() {
    const entries = Object.entries(slotFiles).filter(([, files]) => files && files.length > 0) as Array<
      [DocType, File[]]
    >;
    if (entries.length === 0) {
      setError('Pilih minimal 1 berkas pada slot yang tersedia.');
      return;
    }

    setUploading(true);
    setError('');
    let okCount = 0;

    try {
      for (let i = 0; i < entries.length; i++) {
        const [docType, files] = entries[i];
        const meta = DOC_META[docType];
        setProgress(`Mengunggah ${i + 1}/${entries.length}: ${meta.label}...`);
        const processed = await mergeMultipleFilesToPdf(files, `${meta.filePrefix}.pdf`, {
          autoEnhance: true,
        });
        const res = await fetch('/api/documents/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uploadMode: 'PER_SISWA',
            docType,
            studentId: targetStudent.id,
            fileName: processed.fileName,
            mimeType: processed.mimeType,
            base64: processed.base64,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Gagal unggah ${meta.label}`);
        okCount += 1;
      }

      setSlotFiles({});
      onSuccess(`Berhasil mengunggah ${okCount} jenis berkas untuk ${targetStudent.nama}.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah berkas.');
    } finally {
      setUploading(false);
      setProgress('');
    }
  }

  async function handleUploadCombinedPdf() {
    if (combinedPdfFiles.length === 0) {
      setError('Pilih file PDF gabungan atau beberapa foto untuk digabung.');
      return;
    }

    setUploading(true);
    setError('');
    try {
      setProgress('Menyiapkan & mengompresi 1 PDF gabungan...');
      const processed =
        combinedPdfFiles.length === 1 && combinedPdfFiles[0].type === 'application/pdf'
          ? await processSingleDocumentFile(combinedPdfFiles[0])
          : await mergeMultipleFilesToPdf(combinedPdfFiles, '00_Berkas_Gabungan.pdf', {
              autoEnhance: true,
            });

      setProgress('Mengunggah ke server & Google Drive...');
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadMode: 'PDF_GABUNGAN',
          studentId: targetStudent.id,
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          base64: processed.base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah PDF Gabungan.');

      setCombinedPdfFiles([]);
      onSuccess(
        `1 PDF Gabungan milik ${targetStudent.nama} berhasil diunggah dan ditautkan ke semua berkas wajib.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah PDF Gabungan.');
    } finally {
      setUploading(false);
      setProgress('');
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Upload Semua Berkas — {targetStudent.nama}
              </h3>
              <p className="text-xs text-slate-500">
                Paket {targetStudent.paket} • {targetStudent.tingkat} • NISN: {targetStudent.nisn || '-'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 2 Mode Tab */}
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-2.5">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('TERPISAH');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                  tab === 'TERPISAH'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                6 Berkas Terpisah (Per Slot)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('PDF_GABUNGAN');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                  tab === 'PDF_GABUNGAN'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileStack className="h-3.5 w-3.5" />
                1 PDF Gabungan (Semua Berkas Jadi 1)
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {tab === 'TERPISAH' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ALL_DOC_TYPES.map((dt) => {
                  const meta = DOC_META[dt];
                  const exempt = dt === 'IJAZAH' && !isIjazahRequired(targetStudent.paket);
                  const chosen = slotFiles[dt] || [];

                  return (
                    <label
                      key={dt}
                      className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 transition ${
                        exempt
                          ? 'border-slate-200 bg-slate-50 opacity-60'
                          : chosen.length > 0
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : 'border-slate-200 bg-white hover:border-blue-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-800">{meta.label}</p>
                          <p className="text-[11px] text-slate-500">
                            {exempt ? 'Tidak wajib untuk Paket A' : 'Bisa pilih >1 foto (auto-PDF)'}
                          </p>
                        </div>
                        {chosen.length > 0 ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Upload className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </div>

                      {chosen.length > 0 && (
                        <p className="mt-2 truncate rounded bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                          {chosen.length} file: {chosen.map((f) => f.name).join(', ')}
                        </p>
                      )}

                      <input
                        type="file"
                        multiple
                        disabled={exempt || uploading}
                        accept="image/*,application/pdf"
                        onChange={(e) => {
                          const list = e.target.files ? Array.from(e.target.files) : [];
                          setSlotFiles((prev) => ({ ...prev, [dt]: list }));
                        }}
                        className="hidden"
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950">
                  <p className="font-bold">Semua Berkas Siswa Jadi 1 File PDF</p>
                  <p className="mt-1 text-indigo-800">
                    Cocok jika PKBM sudah menyatukan Form Pendaftaran, KK, Akta, Ijazah, Buku Induk, dan Daftar Hadir milik <strong>{targetStudent.nama}</strong> menjadi 1 file PDF (&lt; 4 MB). Mesin R.A.D.I.T. otomatis membaca seluruh halamannya dan Admin Dinas dapat memeriksanya di Split-Screen.
                  </p>
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-300 bg-slate-50 px-6 py-8 text-center transition hover:border-indigo-500 hover:bg-indigo-50/30">
                  <FileStack className="mb-2 h-8 w-8 text-indigo-600" />
                  <span className="text-sm font-semibold text-slate-800">
                    {combinedPdfFiles.length > 0
                      ? `${combinedPdfFiles.length} file dipilih: ${combinedPdfFiles.map((f) => f.name).join(', ')}`
                      : 'Pilih 1 File PDF Gabungan (atau Beberapa Foto Sekaligus)'}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Ukuran PDF disarankan di bawah 4 MB.
                  </span>
                  <input
                    type="file"
                    multiple
                    disabled={uploading}
                    accept="application/pdf,image/*"
                    onChange={(e) =>
                      setCombinedPdfFiles(e.target.files ? Array.from(e.target.files) : [])
                    }
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {progress && (
              <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800">
                <Loader2 className="h-4 w-4 animate-spin" />
                {progress}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={tab === 'TERPISAH' ? handleUploadTerpisah : handleUploadCombinedPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {tab === 'TERPISAH' ? 'Upload Semua Berkas Terpilih' : 'Upload 1 PDF Gabungan'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
