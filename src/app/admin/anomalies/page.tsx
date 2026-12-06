'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Radar, AlertOctagon, ArrowRight, CheckCircle2 } from 'lucide-react';
import { AdminNav } from '@/components/admin/AdminNav';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { JemprotFooter } from '@/components/ui/JemprotFooter';
import type { GlobalAnomalyItem } from '@/lib/validators';

export default function AdminAnomaliesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [anomalies, setAnomalies] = useState<GlobalAnomalyItem[]>([]);
  const [period, setPeriod] = useState('');
  const [storageMode, setStorageMode] = useState('');

  useEffect(() => {
    fetch('/api/admin/overview')
      .then((res) => {
        if (res.status === 401) {
          router.push('/login');
          return null;
        }
        return res.json();
      })
      .then((json) => {
        if (json) {
          setAnomalies(json.globalAnomalies || []);
          setPeriod(json.activePeriod || '');
          setStorageMode(json.storageMode || '');
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const typeLabel: Record<GlobalAnomalyItem['type'], string> = {
    DUPLICATE_NIK: 'NIK GANDA (Potensi Double Funding BOSP)',
    DUPLICATE_NISN: 'NISN GANDA',
    DUPLICATE_FILE_HASH: 'DOKUMEN IDENTIK (File SHA-256 Sama)',
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AdminNav storageMode={storageMode} activePeriod={period} />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
        <div className="rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 to-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-600 text-white">
              <Radar className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Radar Anomali Global (Lintas PKBM)</h1>
              <p className="text-xs text-slate-600">
                Mendeteksi otomatis 1 NIK / NISN yang terdaftar di lebih dari 1 PKBM serta file berkas identik (SHA-256) yang dipakai untuk siswa berbeda.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : anomalies.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-12 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="mt-3 text-sm font-bold text-slate-900">Tidak Ada Anomali Duplikasi Lintas PKBM!</p>
            <p className="mt-1 text-xs text-slate-500">Seluruh NIK, NISN, dan file hash siswa pada periode ini unik.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {anomalies.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-rose-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertOctagon className="h-5 w-5 text-rose-600" />
                    <span className="text-sm font-bold text-rose-800">{typeLabel[item.type]}</span>
                    {item.crossPkbm && (
                      <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                        LINTAS PKBM
                      </span>
                    )}
                  </div>
                  <code className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                    Nilai Terdeteksi: {item.value}
                  </code>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {item.entries.map((en, idx) => (
                    <div
                      key={`${en.studentId}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-blue-800">{en.pkbmName}</p>
                        <p className="text-sm font-bold text-slate-900">{en.studentName}</p>
                        <p className="text-[11px] text-slate-500">
                          Paket {en.paket} • {en.tingkat}
                          {en.docType ? ` • Berkas: ${en.docType}` : ''}
                        </p>
                      </div>
                      <Link
                        href={`/admin/verify/${en.pkbmId}?studentId=${en.studentId}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        Periksa
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
      <JemprotFooter />
    </div>
  );
}
