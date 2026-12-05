'use client';

import { PDFDocument } from 'pdf-lib';

export interface ImageQualityReport {
  width: number;
  height: number;
  brightness: number; // 0 - 255
  sharpness: number; // Laplacian variance estimate
  isTooDark: boolean;
  isTooSmall: boolean;
  isBlurry: boolean;
  warnings: string[];
}

export interface ProcessedFileResult {
  base64: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  quality?: ImageQualityReport;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}

/**
 * Mengukur kecerahan & ketajaman (Laplacian variance pada sampel) untuk deteksi buram di browser.
 */
function analyzeCanvasQuality(canvas: HTMLCanvasElement): ImageQualityReport {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      width: canvas.width,
      height: canvas.height,
      brightness: 140,
      sharpness: 100,
      isTooDark: false,
      isTooSmall: false,
      isBlurry: false,
      warnings: [],
    };
  }

  // Ambil sampel kecil untuk kecepatan tinggi
  const sampleW = Math.min(320, canvas.width);
  const sampleH = Math.max(1, Math.round((canvas.height / canvas.width) * sampleW));
  const tmp = document.createElement('canvas');
  tmp.width = sampleW;
  tmp.height = sampleH;
  const tctx = tmp.getContext('2d')!;
  tctx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const { data } = tctx.getImageData(0, 0, sampleW, sampleH);

  const gray = new Float32Array(sampleW * sampleH);
  let brightnessSum = 0;
  for (let i = 0; i < gray.length; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    gray[i] = g;
    brightnessSum += g;
  }
  const brightness = brightnessSum / gray.length;

  // Hitung varians Laplacian 4-tetangga
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap =
        gray[idx - sampleW] +
        gray[idx + sampleW] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }
  const mean = count ? lapSum / count : 0;
  const variance = count ? lapSqSum / count - mean * mean : 0;

  const isTooSmall = Math.max(canvas.width, canvas.height) < 500;
  const isTooDark = brightness < 55;
  const isBlurry = variance < 35;

  const warnings: string[] = [];
  if (isTooSmall) warnings.push('Resolusi foto terlalu kecil (< 500px), teks berisiko pecah.');
  if (isTooDark) warnings.push('Foto terlalu gelap, mohon foto ulang di tempat terang.');
  if (isBlurry) warnings.push('Foto terdeteksi kurang tajam/buram, pastikan fokus kamera jelas.');

  return {
    width: canvas.width,
    height: canvas.height,
    brightness: Math.round(brightness),
    sharpness: Math.round(variance),
    isTooDark,
    isTooSmall,
    isBlurry,
    warnings,
  };
}

/**
 * Resize gambar ke maks 1400px, opsional Auto-Enhance kontras untuk FC buram, dan cek kualitas.
 */
export async function processSingleDocumentFile(
  file: File,
  options: { autoEnhance?: boolean; maxDim?: number } = {}
): Promise<ProcessedFileResult> {
  const maxDim = options.maxDim || 1400;

  // PDF langsung dikonversi ke Base64 tanpa rasterisasi
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const dataUrl = await fileToDataUrl(file);
    const base64 = dataUrl.split(',')[1] || '';
    return {
      base64,
      mimeType: 'application/pdf',
      fileName: file.name,
      sizeBytes: file.size,
    };
  }

  const dataUrl = await fileToDataUrl(file);
  const img = await loadImage(dataUrl);

  let targetW = img.width;
  let targetH = img.height;
  if (Math.max(targetW, targetH) > maxDim) {
    const ratio = maxDim / Math.max(targetW, targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;

  if (options.autoEnhance) {
    ctx.filter = 'contrast(1.18) brightness(1.04) saturate(0.9)';
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  ctx.filter = 'none';

  const quality = analyzeCanvasQuality(canvas);
  const outUrl = canvas.toDataURL('image/jpeg', 0.82);
  const base64 = outUrl.split(',')[1] || '';
  const sizeBytes = Math.round((base64.length * 3) / 4);

  return {
    base64,
    mimeType: 'image/jpeg',
    fileName: file.name.replace(/\.[^.]+$/, '.jpg'),
    sizeBytes,
    quality,
  };
}

/**
 * Auto-Gabung Multi-Foto menjadi 1 PDF di Browser (misal Form Pendaftaran 2 halaman / Daftar Hadir multi-bulan).
 */
export async function mergeMultipleFilesToPdf(
  files: File[],
  outputFileName: string,
  options: { autoEnhance?: boolean } = {}
): Promise<ProcessedFileResult> {
  if (files.length === 1) {
    return processSingleDocumentFile(files[0], options);
  }

  const pdfDoc = await PDFDocument.create();
  const aggregatedWarnings: string[] = [];
  let minSharpness = 9999;
  let minBrightness = 255;

  for (const f of files) {
    const processed = await processSingleDocumentFile(f, options);
    if (processed.quality) {
      minSharpness = Math.min(minSharpness, processed.quality.sharpness);
      minBrightness = Math.min(minBrightness, processed.quality.brightness);
      if (processed.quality.warnings.length > 0) {
        aggregatedWarnings.push(`${f.name}: ${processed.quality.warnings[0]}`);
      }
    }

    const bytes = Uint8Array.from(atob(processed.base64), (c) => c.charCodeAt(0));

    if (processed.mimeType === 'application/pdf') {
      const donor = await PDFDocument.load(bytes);
      const copied = await pdfDoc.copyPages(donor, donor.getPageIndices());
      copied.forEach((p) => pdfDoc.addPage(p));
    } else {
      const embedded = await pdfDoc.embedJpg(bytes);
      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: embedded.width,
        height: embedded.height,
      });
    }
  }

  const mergedBytes = await pdfDoc.save();
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < mergedBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...mergedBytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);

  return {
    base64,
    mimeType: 'application/pdf',
    fileName: outputFileName.endsWith('.pdf') ? outputFileName : `${outputFileName}.pdf`,
    sizeBytes: mergedBytes.byteLength,
    quality: {
      width: 1400,
      height: 1400,
      brightness: minBrightness === 255 ? 140 : minBrightness,
      sharpness: minSharpness === 9999 ? 100 : minSharpness,
      isTooDark: minBrightness < 55,
      isTooSmall: false,
      isBlurry: minSharpness < 35,
      warnings: aggregatedWarnings,
    },
  };
}
