'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileSpreadsheet, FileText, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { AdminNav } from '@/components/admin/AdminNav';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { JemprotFooter } from '@/components/ui/JemprotFooter';
import type { Student, StudentDocument } from '@/types/bosp';

interface PkbmOption {
  id: string;
  nama_pkbm: string;
  npsn: string;
  kecamatan: string;
}

export default function AdminReportsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [pkbms, setPkbms] = useState<PkbmOption[]>([]);
  const [selectedPkbmId, setSelectedPkbmId] = useState('ALL');
  const [period, setPeriod] = useState('');
  const [storageMode, setStorageMode] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [docs, setDocs] = useState<StudentDocument[]>([]);
  const [savingPdf, setSavingPdf] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    async function init() {
      const ovRes = await fetch('/api/admin/overview');
      if (ovRes.status === 401) {
        router.push('/login');
        return;
      }
      const ov = await ovRes.json();
      setPkbms(ov.pkbmStats || []);
      setPeriod(ov.activePeriod || '');
      setStorageMode(ov.storageMode || '');

      const stRes = await fetch('/api/students');
      const st = await stRes.json();
      setStudents(st.students || []);
      setDocs(st.student_documents || []);
      setLoading(false);
    }
    init();
  }, [router]);

  const pkbmMap = new Map(pkbms.map((p) => [p.id, p]));
  const filtered = students.filter((s) =>
    selectedPkbmId === 'ALL' ? true : s.pkbm_id === selectedPkbmId
  );

  function handleExportExcel() {
    const rows = filtered.map((s, idx) => {
      const p = pkbmMap.get(s.pkbm_id);
      const sDocs = docs.filter((d) => d.student_id === s.id);
      const has = (t: string) => (sDocs.some((d) => d.doc_type === t && d.gdrive_file_id) ? 'Ada' : '-');
      return {
        No: idx + 1,
        Periode: s.period,
        PKBM: p?.nama_pkbm || s.pkbm_id,
        NPSN: p?.npsn || '-',
        Paket: `Paket ${s.paket}`,
        Tingkat: s.tingkat,
        Rombel: s.rombel || '-',
        Nama_Siswa: s.nama,
        NISN: s.nisn || '-',
        NIK: s.nik || '-',
        No_KK: s.no_kk || '-',
        Tempat_Lahir: s.tempat_lahir || '-',
        Tanggal_Lahir: s.tanggal_lahir || '-',
        JK: s.jenis_kelamin || '-',
        Nama_Ibu: s.nama_ibu || '-',
        Form_Daftar: has('FORM_PENDAFTARAN'),
        KK: has('KK'),
        Akta: has('AKTA'),
        Ijazah: s.paket === 'A' ? 'Tidak Wajib' : has('IJAZAH'),
        Buku_Induk: has('BUKU_INDUK'),
        Daftar_Hadir: has('DAFTAR_HADIR'),
        Kehadiran_Persen: s.attendance_pct !== null ? `${s.attendance_pct}%` : '-',
        Status_BOSP: s.bosp_status,
        Catatan_Anomali: (s.anomaly_flags || []).join('; ') || '-',
        Catatan_Verifikator: s.verifier_notes || '-',
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Verval_BOSP');
    const nameSuffix = selectedPkbmId === 'ALL' ? 'Semua_PKBM' : pkbmMap.get(selectedPkbmId)?.nama_pkbm || 'PKBM';
    XLSX.writeFile(wb, `Rekap_Verval_BOSP_${period}_${nameSuffix.replace(/\s+/g, '_')}.xlsx`);
    setToast('File Excel rekapitulasi berhasil diunduh.');
  }

  async function handleGenerateBeritaAcaraPdf() {
    setSavingPdf(true);
    setToast('');
    try {
      const targetPkbm = selectedPkbmId === 'ALL' ? null : pkbmMap.get(selectedPkbmId) || null;
      const titlePkbm = targetPkbm ? `${targetPkbm.nama_pkbm} (NPSN: ${targetPkbm.npsn})` : 'Seluruh PKBM (Rekap Dinas)';

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text('BERITA ACARA VERIFIKASI DAN VALIDASI DATA SISWA BOSP KESETARAAN', 105, 18, { align: 'center' });
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Periode Anggaran: ${period}  |  Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}`, 105, 25, {
        align: 'center',
      });
      doc.line(14, 29, 196, 29);

      doc.setFontSize(10);
      doc.text(`Lembaga / Cakupan : ${titlePkbm}`, 14, 37);
      doc.text(`Total Siswa Usulan : ${filtered.length} peserta didik`, 14, 43);

      const summaryRows = (['A', 'B', 'C'] as const).map((pkt) => {
        const sub = filtered.filter((s) => s.paket === pkt);
        return [
          `Program Paket ${pkt}`,
          sub.length,
          sub.filter((s) => s.bosp_status === 'VALID_BOSP').length,
          sub.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length,
          sub.filter((s) => s.bosp_status === 'TMS_REJECTED').length,
        ];
      });
      summaryRows.push([
        'TOTAL KESELURUHAN',
        filtered.length,
        filtered.filter((s) => s.bosp_status === 'VALID_BOSP').length,
        filtered.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length,
        filtered.filter((s) => s.bosp_status === 'TMS_REJECTED').length,
      ]);

      autoTable(doc, {
        startY: 48,
        head: [['Program', 'Total Usulan', 'Valid BOSP', 'Perlu Revisi', 'TMS / Ditolak']],
        body: summaryRows,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138] },
      });

      const tmsList = filtered.filter((s) => s.bosp_status === 'TMS_REJECTED' || s.bosp_status === 'REVISION_REQUESTED');
      const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 90;

      doc.setFont('helvetica', 'bold');
      doc.text('Lampiran Daftar Siswa TMS / Perlu Revisi:', 14, finalY + 10);

      autoTable(doc, {
        startY: finalY + 14,
        head: [['No', 'Nama Siswa', 'Paket/Tingkat', 'Status', 'Alasan / Catatan']],
        body:
          tmsList.length > 0
            ? tmsList.map((s, idx) => [
                idx + 1,
                s.nama,
                `Paket ${s.paket} - ${s.tingkat}`,
                s.bosp_status,
                s.verifier_notes || (s.anomaly_flags || []).join('; ') || '-',
              ])
            : [['-', 'Tidak ada siswa berstatus TMS atau Revisi', '-', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [185, 28, 28] },
      });

      const sigY = Math.min(
        ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140) + 18,
        250
      );
      doc.setFont('helvetica', 'normal');
      doc.text('Mengetahui,', 30, sigY);
      doc.text('Tim Verifikator Dinas Pendidikan,', 130, sigY);
      doc.text('Kepala / Pimpinan PKBM', 30, sigY + 6);
      doc.text('Verifikator BOSP Kesetaraan', 130, sigY + 6);
      doc.text('( ........................................ )', 25, sigY + 28);
      doc.text('( ........................................ )', 125, sigY + 28);

      const safeFileName = `Berita_Acara_BOSP_${period}_${(targetPkbm?.nama_pkbm || 'Semua_PKBM').replace(/\s+/g, '_')}.pdf`;
      doc.save(safeFileName);

      // Arsipkan otomatis ke folder Google Drive 00_BERITA_ACARA_PDF
      const dataUri = doc.output('datauristring');
      const base64 = dataUri.split(',')[1] || '';
      const archiveRes = await fetch('/api/reports/berita-acara', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pkbmName: targetPkbm?.nama_pkbm || 'Semua_PKBM',
          fileName: safeFileName,
          base64,
        }),
      });
      const archiveData = await archiveRes.json();
      setToast(
        archiveRes.ok
          ? `Berita Acara PDF diunduh & diarsipkan otomatis ke ${archiveData.folder}`
          : 'Berita Acara PDF diunduh.'
      );
    } finally {
      setSavingPdf(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AdminNav storageMode={storageMode} activePeriod={period} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" /> {toast}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div>
            <h1 className="text-base font-bold text-slate-900">Laporan Hasil Verifikasi &amp; Berita Acara BOSP</h1>
            <p className="text-xs text-slate-500">
              Export Excel rekap by-name by-address atau cetak Berita Acara PDF (otomatis terarsip ke folder <code>00_BERITA_ACARA_PDF</code>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedPkbmId}
              onChange={(e) => setSelectedPkbmId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">Semua PKBM ({students.length} siswa)</option>
              {pkbms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama_pkbm} ({p.npsn})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel (.xlsx)
            </button>

            <button
              type="button"
              disabled={savingPdf}
              onClick={handleGenerateBeritaAcaraPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Cetak &amp; Arsipkan Berita Acara PDF
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">PKBM</th>
                    <th className="px-4 py-3">Nama Siswa</th>
                    <th className="px-3 py-3">Paket / Tingkat</th>
                    <th className="px-3 py-3">NIK (Hasil KK)</th>
                    <th className="px-3 py-3 text-center">Kehadiran</th>
                    <th className="px-3 py-3">Status Akhir</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {pkbmMap.get(s.pkbm_id)?.nama_pkbm || s.pkbm_id}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">{s.nama}</td>
                      <td className="px-3 py-3">
                        Paket {s.paket} • {s.tingkat}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px]">{s.nik || '-'}</td>
                      <td className="px-3 py-3 text-center font-semibold">
                        {s.attendance_pct !== null ? `${s.attendance_pct}%` : '-'}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={s.bosp_status} />
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">
                        {s.verifier_notes || (s.anomaly_flags || []).join('; ') || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
      <JemprotFooter />
    </div>
  );
}
