'use client';

import { useState } from 'react';
import * as XLSX from 'xlsx';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, FileSpreadsheet, Upload, CheckCircle2, AlertCircle } from 'lucide-react';

interface ParsedRow {
  paket: string;
  tingkat: string;
  rombel: string;
  nama: string;
  nisn: string;
}

export function ExcelImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');

  function handleDownloadTemplate() {
    const sample = [
      { Paket: 'A', Tingkat: 'Kelas 6', Rombel: 'A-6A', Nama: 'Ahmad Fauzi', NISN: '0139988771' },
      { Paket: 'B', Tingkat: 'Kelas 9', Rombel: 'B-9A', Nama: 'Siti Nurhaliza', NISN: '0091122334' },
      { Paket: 'C', Tingkat: 'Kelas 12', Rombel: 'C-12A', Nama: 'Rudi Hartono', NISN: '0064455667' },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [{ wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 28 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_Siswa_PKBM');
    XLSX.writeFile(wb, 'Template_Roster_Siswa_BOSP_PKBM.xlsx');
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError('');
    setResultMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      const mapped: ParsedRow[] = json
        .map((r) => {
          const getVal = (candidates: string[]) => {
            for (const key of Object.keys(r)) {
              const low = key.toLowerCase().trim();
              if (candidates.some((c) => low === c || low.includes(c))) {
                return String(r[key] ?? '').trim();
              }
            }
            return '';
          };
          return {
            paket: getVal(['paket', 'program']),
            tingkat: getVal(['tingkat', 'kelas']),
            rombel: getVal(['rombel', 'kelompok']),
            nama: getVal(['nama', 'peserta didik', 'siswa']),
            nisn: getVal(['nisn']),
          };
        })
        .filter((r) => r.nama.length > 0);

      if (mapped.length === 0) {
        setError('Tidak ditemukan baris siswa dengan kolom "Nama". Gunakan template resmi.');
        setRows([]);
        return;
      }
      setRows(mapped);
    } catch {
      setError('Gagal membaca file Excel/CSV. Pastikan format file valid.');
    }
  }

  async function handleImport() {
    if (rows.length === 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mengimpor data siswa.');
        return;
      }
      setResultMsg(
        `Berhasil mengimpor ${data.importedCount} siswa${
          data.skippedDuplicates ? ` (${data.skippedDuplicates} duplikat dilewati)` : ''
        }.`
      );
      setRows([]);
      onImported();
    } catch {
      setError('Gagal mengirim data ke server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Import Roster Siswa (Excel Minimalis)</h3>
                  <p className="text-xs text-slate-500">
                    Cukup 5 kolom: Paket, Tingkat, Rombel (opsional), Nama, NISN. NIK &amp; TTL akan diambil AI dari KK/Akta.
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="text-xs text-blue-900">
                  <p className="font-semibold">Belum punya format Excel-nya?</p>
                  <p className="mt-0.5 text-blue-700">Unduh template resmi agar judul kolom 100% langsung terbaca.</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800"
                >
                  <Download className="h-4 w-4" />
                  Download Template (.xlsx)
                </button>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition hover:border-blue-500 hover:bg-blue-50/40">
                <Upload className="mb-2 h-8 w-8 text-slate-400" />
                <span className="text-sm font-semibold text-slate-800">
                  {fileName ? `File dipilih: ${fileName}` : 'Pilih File Excel (.xlsx / .xls / .csv)'}
                </span>
                <span className="mt-1 text-xs text-slate-500">Klik di sini untuk memilih file dari komputer</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              {resultMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {resultMsg}
                </div>
              )}

              {rows.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">
                    Pratinjau Data Terbaca ({rows.length} siswa):
                  </p>
                  <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Paket</th>
                          <th className="px-3 py-2">Tingkat</th>
                          <th className="px-3 py-2">Rombel</th>
                          <th className="px-3 py-2">Nama Siswa</th>
                          <th className="px-3 py-2">NISN</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.slice(0, 50).map((r, i) => (
                          <tr key={i}>
                            <td className="px-3 py-1.5 text-slate-400">{i + 1}</td>
                            <td className="px-3 py-1.5 font-semibold">Paket {r.paket || 'C'}</td>
                            <td className="px-3 py-1.5">{r.tingkat || '-'}</td>
                            <td className="px-3 py-1.5">{r.rombel || '-'}</td>
                            <td className="px-3 py-1.5 font-medium text-slate-900">{r.nama}</td>
                            <td className="px-3 py-1.5 font-mono text-slate-600">{r.nisn || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={rows.length === 0 || loading}
                onClick={handleImport}
                className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? 'Mengimpor...' : `Simpan ${rows.length} Siswa`}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
