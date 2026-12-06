'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  KeyRound,
  Radar,
  FileBarChart2,
  LogOut,
  Settings,
  ChevronDown,
} from 'lucide-react';
import { LOGO_KARANGANYAR_URL } from '@/components/ui/JemprotFooter';

const LINKS = [
  { href: '/admin', label: 'Dashboard PKBM', desc: 'Rekap lembaga & verval siswa', icon: LayoutDashboard },
  { href: '/admin/accounts', label: 'Akun & Password PKBM', desc: 'Lihat, reset & kunci akses PKBM', icon: KeyRound },
  { href: '/admin/anomalies', label: 'Radar Anomali Global', desc: 'NIK, NISN & berkas ganda lintas PKBM', icon: Radar },
  { href: '/admin/reports', label: 'Berita Acara & Export', desc: 'Cetak PDF & unduh rekap Excel', icon: FileBarChart2 },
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
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const currentItem =
    LINKS.find((item) =>
      item.href === '/admin'
        ? pathname === '/admin' || pathname.startsWith('/admin/verify')
        : pathname.startsWith(item.href)
    ) || LINKS[0];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-2xs backdrop-blur-xs">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link href="/admin" className="flex items-center gap-3 group">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5 transition group-hover:border-blue-300">
            <img
              src={LOGO_KARANGANYAR_URL}
              alt="Logo Kab. Karanganyar"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 leading-tight">
              Verval BOSP Kesetaraan — Bidang PAUD &amp; DIKMAS
            </p>
            <p className="text-[11px] text-slate-500">
              Disdikbud Kab. Karanganyar • Periode: <strong>{activePeriod || '2026_Tahap_1'}</strong>
              {storageMode && (
                <>
                  {' '}
                  •{' '}
                  <span
                    className={`font-semibold ${
                      storageMode === 'GOOGLE_APPS_SCRIPT' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {storageMode === 'GOOGLE_APPS_SCRIPT' ? 'Google Sheets + Drive' : 'Mode Lokal'}
                  </span>
                </>
              )}
            </p>
          </div>
        </Link>

        {/* Kanan: 1 Tombol Setting/Menu + Tombol Keluar selalu terlihat */}
        <div className="flex items-center gap-2">
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-blue-400 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4 text-blue-700" />
              <span className="hidden sm:inline">{currentItem.label}</span>
              <span className="sm:hidden">Menu</span>
              <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition ${menuOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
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
                        onClick={() => setMenuOpen(false)}
                        className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition ${
                          active
                            ? 'bg-blue-50 text-blue-800'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold">{item.label}</p>
                          <p className="text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                      </Link>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
