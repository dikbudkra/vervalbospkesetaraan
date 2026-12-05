import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { loadUploadedFile, readDatabase } from '@/lib/storage-adapter';

/**
 * Private File Proxy (UU PDP):
 * File di Google Drive tetap PRIVATE. Hanya pengguna login (Admin / PKBM pemilik)
 * atau pemegang Batch Magic Link sah (dengan verifikasi NPSN) yang dapat mengakses berkas ini.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  const { searchParams } = new URL(req.url);
  const revisionToken = searchParams.get('revisionToken') || '';
  const revisionNpsn = searchParams.get('npsn') || '';

  const session = await getSession();
  const db = await readDatabase();

  // Cari pemilik file (bisa dari student_documents atau collective_documents)
  const docOwner =
    db.student_documents.find((d) => d.gdrive_file_id === fileId)?.pkbm_id ||
    db.collective_documents.find((c) => c.gdrive_file_id === fileId)?.pkbm_id;

  let authorized = false;
  if (session?.role === 'ADMIN') {
    authorized = true;
  } else if (session?.role === 'PKBM' && session.pkbmId && (!docOwner || docOwner === session.pkbmId)) {
    authorized = true;
  } else if (revisionToken) {
    const batch = db.revision_batches.find((b) => b.token === revisionToken);
    if (batch && new Date(batch.expires_at).getTime() >= Date.now()) {
      const pkbm = db.pkbm_accounts.find((p) => p.id === batch.pkbm_id);
      if (
        pkbm &&
        pkbm.npsn.toLowerCase() === revisionNpsn.trim().toLowerCase() &&
        (!docOwner || docOwner === batch.pkbm_id)
      ) {
        authorized = true;
      }
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Akses berkas ditolak (Private Drive Proxy).' }, { status: 403 });
  }

  const file = await loadUploadedFile(fileId);
  if (!file) {
    return NextResponse.json({ error: 'Berkas tidak ditemukan.' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `inline; filename="${file.fileName}"`,
      'Cache-Control': 'private, max-age=300',
    },
  });
}
