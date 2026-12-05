import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Verval BOSP Kesetaraan — Verifikasi & Validasi Siswa PKBM',
  description:
    'Sistem Verifikasi dan Validasi 6 Berkas Siswa PKBM untuk BOSP Kesetaraan berbasis AI Gemini Flash, Google Sheets & Google Drive.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
