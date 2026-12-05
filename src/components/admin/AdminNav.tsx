'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShieldCheck,
  LayoutDashboard,
  KeyRound,
  Radar,
  FileBarChart2,
  LogOut,
} from 'lucide-react';

const LINKS = [
  { href: '/admin', label: 'Dashboard PKBM', icon: LayoutDashboard },
  { href: '/admin/accounts', label: 'Akun & Password PKBM', icon: KeyRound },
  { href: '/admin/anomalies', label: 'Radar Anomali Global', icon: Radar },
  { href: '/admin/reports', label: 'Berita Acara & Export', icon: FileBarChart2 },
];

export function AdminNav({
  storageMode,
  activePeriod,
}: {
  storageMode?: string;
  activePeriod?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Verval BOSP Kesetaraan — Dinas Pendidikan</p>
            <p className="text-[11px] text-slate-500">
              Periode: <strong>{activePeriod || '2026_Tahap_1'}</strong> • Storage:{' '}
              <span className="font-semibold text-blue-700">
                {storageMode === 'GOOGLE_APPS_SCRIPT' ? 'Google Sheets + Drive' : 'Lokal (Fallback Test)'}
              </span>
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1">
          {LINKS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/admin'
                ? pathname === '/admin' || pathname.startsWith('/admin/verify')
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={handleLogout}
            className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </nav>
      </div>
    </header>
  );
}
