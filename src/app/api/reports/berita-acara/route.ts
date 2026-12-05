import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { readDatabase, saveUploadedFile } from '@/lib/storage-adapter';

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    pkbmName: string;
    fileName: string;
    base64: string;
  };
  if (!body.base64 || !body.fileName) {
    return NextResponse.json({ error: 'File PDF Berita Acara wajib dikirim.' }, { status: 400 });
  }

  const db = await readDatabase();
  const activePeriod = db.app_settings.active_period;

  const saved = await saveUploadedFile({
    folderParts: [activePeriod, '00_BERITA_ACARA_PDF'],
    fileName: body.fileName,
    mimeType: 'application/pdf',
    base64: body.base64,
  });

  return NextResponse.json({
    ok: true,
    fileId: saved.fileId,
    folder: `${activePeriod}/00_BERITA_ACARA_PDF/${body.fileName}`,
  });
}
