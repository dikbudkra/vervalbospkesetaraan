import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getKeyPoolSummary } from '@/lib/gemini-rotator';
import { isGasConfigured, readDatabase, writeDatabase } from '@/lib/storage-adapter';
import { computeGlobalAnomalies } from '@/lib/validators';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const db = await readDatabase();
  const activePeriod = searchParams.get('period') || db.app_settings.active_period;

  const periodStudents = db.students.filter((s) => s.period === activePeriod);
  const periodStudentIds = new Set(periodStudents.map((s) => s.id));
  const periodDocs = db.student_documents.filter((d) => periodStudentIds.has(d.student_id));

  const pkbmStats = db.pkbm_accounts.map((acc) => {
    const list = periodStudents.filter((s) => s.pkbm_id === acc.id);
    return {
      id: acc.id,
      nama_pkbm: acc.nama_pkbm,
      npsn: acc.npsn,
      kecamatan: acc.kecamatan,
      wa_operator: acc.wa_operator,
      is_locked: acc.is_locked,
      must_change_password: acc.must_change_password,
      total: list.length,
      paketA: list.filter((s) => s.paket === 'A').length,
      paketB: list.filter((s) => s.paket === 'B').length,
      paketC: list.filter((s) => s.paket === 'C').length,
      valid: list.filter((s) => s.bosp_status === 'VALID_BOSP').length,
      revisi: list.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length,
      tms: list.filter((s) => s.bosp_status === 'TMS_REJECTED').length,
      ready: list.filter((s) => s.bosp_status === 'READY_TO_VERIFY').length,
      draft: list.filter((s) => s.bosp_status === 'DRAFT').length,
      anomalyCount: list.filter((s) => (s.anomaly_flags || []).length > 0).length,
    };
  });

  const globalAnomalies = computeGlobalAnomalies(periodStudents, periodDocs, db.pkbm_accounts);

  return NextResponse.json({
    ok: true,
    storageMode: isGasConfigured() ? 'GOOGLE_APPS_SCRIPT' : 'LOCAL_FALLBACK',
    settings: db.app_settings,
    activePeriod,
    keyPool: getKeyPoolSummary(),
    totals: {
      totalPkbm: db.pkbm_accounts.length,
      totalStudents: periodStudents.length,
      valid: periodStudents.filter((s) => s.bosp_status === 'VALID_BOSP').length,
      revisi: periodStudents.filter((s) => s.bosp_status === 'REVISION_REQUESTED').length,
      tms: periodStudents.filter((s) => s.bosp_status === 'TMS_REJECTED').length,
      ready: periodStudents.filter((s) => s.bosp_status === 'READY_TO_VERIFY').length,
      draft: periodStudents.filter((s) => s.bosp_status === 'DRAFT').length,
      globalAnomaliesCount: globalAnomalies.length,
    },
    pkbmStats,
    globalAnomalies,
    recentLogs: db.verification_logs.slice(-25).reverse(),
    revisionBatches: db.revision_batches.slice(-20).reverse(),
  });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json()) as {
    min_attendance_pct?: number;
    active_period?: string;
    new_period?: string;
  };

  const db = await readDatabase();
  if (typeof body.min_attendance_pct === 'number' && body.min_attendance_pct >= 0 && body.min_attendance_pct <= 100) {
    db.app_settings.min_attendance_pct = body.min_attendance_pct;
  }
  if (body.new_period && body.new_period.trim()) {
    const clean = body.new_period.trim().replace(/\s+/g, '_');
    if (!db.app_settings.available_periods.includes(clean)) {
      db.app_settings.available_periods.push(clean);
    }
    db.app_settings.active_period = clean;
  } else if (body.active_period && body.active_period.trim()) {
    db.app_settings.active_period = body.active_period.trim();
  }

  await writeDatabase(db);
  return NextResponse.json({ ok: true, settings: db.app_settings });
}
