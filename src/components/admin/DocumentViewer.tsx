'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  Contrast,
  Maximize2,
  Minimize2,
  RotateCcw,
  ExternalLink,
  AlertTriangle,
  FileCheck2,
  Users,
  SlidersHorizontal,
  Move,
} from 'lucide-react';

interface DocumentViewerProps {
  fileId: string;
  mimeType: string;
  docLabel: string;
  isCollective: boolean;
  isCombinedPdf?: boolean;
  substituteLabel?: string;
  isExemptPaketA?: boolean;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  rotation: number;
  setRotation: React.Dispatch<React.SetStateAction<number>>;
}

export function DocumentViewer({
  fileId,
  mimeType,
  docLabel,
  isCollective,
  isCombinedPdf,
  substituteLabel,
  isExemptPaketA,
  zoom,
  setZoom,
  rotation,
  setRotation,
}: DocumentViewerProps) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrastVal, setContrastVal] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset posisi saat ganti file
  useEffect(() => {
    setPan({ x: 0, y: 0 });
  }, [fileId]);

  function resetView() {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrastVal(100);
    setHighContrast(false);
  }

  function handleWheel(e: React.WheelEvent) {
    if (!fileId || mimeType === 'application/pdf') return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => Math.min(4, Math.max(0.4, Number((z + delta).toFixed(2)))));
  }

  function handleMouseDown(e: React.MouseEvent) {
    if (!fileId || mimeType === 'application/pdf') return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  }

  function handleMouseUp() {
    setIsDragging(false);
    dragStartRef.current = null;
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (!fileId || mimeType === 'application/pdf') return;
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartRef.current = { dist, zoom };
      dragStartRef.current = null;
    } else if (e.touches.length === 1) {
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
      pinchStartRef.current = null;
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!fileId || mimeType === 'application/pdf') return;
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scale = dist / Math.max(pinchStartRef.current.dist, 1);
      setZoom(Math.min(4, Math.max(0.4, Number((pinchStartRef.current.zoom * scale).toFixed(2)))));
    } else if (e.touches.length === 1 && dragStartRef.current) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
    }
  }

  function handleTouchEnd() {
    dragStartRef.current = null;
    pinchStartRef.current = null;
  }

  const effectiveContrast = highContrast ? Math.max(contrastVal, 145) : contrastVal;
  const effectiveBrightness = highContrast ? Math.max(brightness, 106) : brightness;
  const filterCss = `contrast(${effectiveContrast}%) brightness(${effectiveBrightness}%) ${
    highContrast ? 'grayscale(0.5)' : ''
  }`;

  function renderCanvas(tall: boolean) {
    return (
      <div
        ref={!tall ? containerRef : undefined}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex flex-1 select-none items-center justify-center overflow-hidden bg-slate-900 p-2 ${
          fileId && mimeType !== 'application/pdf'
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : ''
        }`}
        style={{ touchAction: 'none' }}
      >
        <AnimatePresence mode="wait">
          {isExemptPaketA && !fileId ? (
            <motion.div
              key="exempt"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-sm rounded-2xl border border-emerald-400/30 bg-emerald-950/60 p-6 text-center text-emerald-100"
            >
              <FileCheck2 className="mx-auto h-10 w-10 text-emerald-400" />
              <p className="mt-3 text-sm font-bold">Ijazah Tidak Wajib untuk Paket A</p>
              <p className="mt-1 text-xs text-emerald-200/80">
                Siswa terdaftar pada Program Paket A (Setara SD), sehingga syarat Ijazah jenjang sebelumnya otomatis terpenuhi.
              </p>
            </motion.div>
          ) : !fileId ? (
            <motion.div
              key="missing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-sm rounded-2xl border border-slate-700 bg-slate-800/80 p-6 text-center text-slate-300"
            >
              <AlertTriangle className="mx-auto h-9 w-9 text-amber-400" />
              <p className="mt-3 text-sm font-bold text-white">Berkas Belum Diunggah</p>
              <p className="mt-1 text-xs text-slate-400">
                Operator PKBM belum mengunggah <strong>{docLabel}</strong> untuk siswa ini. Tekan <code>R</code> untuk menandai Revisi.
              </p>
            </motion.div>
          ) : mimeType === 'application/pdf' ? (
            <iframe
              key={fileId}
              src={`/api/files/${fileId}`}
              className="h-full w-full rounded-lg bg-white"
            />
          ) : (
            <motion.img
              key={fileId}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              draggable={false}
              src={`/api/files/${fileId}`}
              alt={docLabel}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                filter: filterCss,
              }}
              className="max-h-full max-w-full rounded object-contain transition-transform duration-75"
            />
          )}
        </AnimatePresence>

        {/* Hint gestur di pojok bawah kiri */}
        {fileId && mimeType !== 'application/pdf' && (
          <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-lg bg-black/60 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-xs">
            <Move className="mr-1 inline h-3 w-3" />
            Scroll / Cubit 2 jari untuk Zoom • Klik &amp; Geser gambar
          </div>
        )}
      </div>
    );
  }

  function renderToolbar(inFullscreen: boolean) {
    return (
      <div className="border-b border-slate-200 bg-white px-3 py-2 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-800">{docLabel}</span>
            {isCollective && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                <Users className="h-3 w-3" /> Kolektif Rombel
              </span>
            )}
            {isCombinedPdf && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                PDF Gabungan Semua Berkas (Scroll halaman)
              </span>
            )}
            {substituteLabel && substituteLabel !== 'PDF Gabungan' && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Pengganti: {substituteLabel}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(z - 0.25, 0.4))}
              className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"
              title="Perkecil (-)"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-[11px] font-semibold">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(z + 0.25, 4))}
              className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"
              title="Perbesar (+)"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"
              title="Putar 90° (Space)"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              title="Reset posisi & zoom 1:1"
            >
              <RotateCcw className="inline h-3 w-3 mr-1" />1:1
            </button>
            <button
              type="button"
              onClick={() => setHighContrast((c) => !c)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold ${
                highContrast
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Mode Tajam Fotokopi Buram"
            >
              <Contrast className="h-3.5 w-3.5" /> Kontras
            </button>
            <button
              type="button"
              onClick={() => setShowSliders((s) => !s)}
              className={`rounded border p-1.5 ${
                showSliders ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 hover:bg-slate-100'
              }`}
              title="Atur Kecerahan & Kontras Manual"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            {fileId && (
              <a
                href={`/api/files/${fileId}`}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                title="Buka file asli di tab baru"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              title={inFullscreen ? 'Keluar Layar Penuh' : 'Perbesar Penuh Layar'}
            >
              {inFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{inFullscreen ? 'Tutup' : 'Penuh'}</span>
            </button>
          </div>
        </div>

        {showSliders && (
          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 px-3 py-2 text-[11px]">
            <label className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">Terang: {brightness}%</span>
              <input
                type="range"
                min={60}
                max={180}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-24 accent-blue-700"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">Kontras: {contrastVal}%</span>
              <input
                type="range"
                min={70}
                max={220}
                value={contrastVal}
                onChange={(e) => setContrastVal(Number(e.target.value))}
                className="w-24 accent-blue-700"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderToolbar(false)}
        {renderCanvas(false)}
      </div>

      {/* Modal Fullscreen 95vw x 92vh */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-4 backdrop-blur-xs">
          <div className="flex h-[94vh] w-[96vw] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-white shadow-2xl">
            {renderToolbar(true)}
            {renderCanvas(true)}
          </div>
        </div>
      )}
    </>
  );
}
