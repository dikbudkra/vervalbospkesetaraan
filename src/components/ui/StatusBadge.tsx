'use client';

import type { BospStatus } from '@/types/bosp';

const STATUS_STYLE: Record<BospStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  PENDING_AI: { label: 'Proses AI', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  READY_TO_VERIFY: { label: 'Siap Verval', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  REVISION_REQUESTED: { label: 'Perlu Revisi', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  VALID_BOSP: { label: 'Valid BOSP', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  TMS_REJECTED: { label: 'TMS / Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function StatusBadge({ status }: { status: BospStatus }) {
  const cfg = STATUS_STYLE[status] || STATUS_STYLE.DRAFT;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
