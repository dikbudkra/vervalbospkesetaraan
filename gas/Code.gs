/**
 * ============================================================================
 * Google Apps Script Backend — Verval BOSP Kesetaraan (Bidang PUD DIKMAS)
 * Folder Induk Drive: Verifikasi BOSP Kesetaraan
 * Folder ID: 14x7MMem6c13vI7m6npG3_uCrGY5vLg2X
 * ============================================================================
 * Seluruh Nama Sheet & Nama Kolom menggunakan Bahasa Indonesia.
 */

const DEFAULT_ROOT_FOLDER_ID = '14x7MMem6c13vI7m6npG3_uCrGY5vLg2X';
const DEFAULT_SECRET_KEY = 'bosp-kesetaraan-secret-2026';
const DB_SPREADSHEET_NAME = 'Database_Verval_BOSP_Kesetaraan';

const SHEETS_SCHEMA = {
  'Master PKBM': ['Nama PKBM', 'NPSN', 'Username'],
  Akun_PKBM: [
    'id',
    'nama_pkbm',
    'username',
    'npsn',
    'hash_password',
    'password_awal_tampil',
    'wajib_ganti_password',
    'kecamatan',
    'nama_operator',
    'wa_operator',
    'dikunci',
    'diperbarui_pada',
  ],
  Data_Siswa: [
    'id',
    'id_pkbm',
    'periode',
    'paket',
    'tingkat',
    'rombel',
    'nama',
    'nisn',
    'nik',
    'no_kk',
    'tempat_lahir',
    'tanggal_lahir',
    'jenis_kelamin',
    'nama_ibu',
    'alamat_singkat',
    'status_bosp',
    'persentase_hadir',
    'dokumen_pengganti_json',
    'hasil_ai_json',
    'bendera_anomali_json',
    'catatan_verifikator',
    'diperbarui_pada',
  ],
  Berkas_Siswa: [
    'id',
    'id_siswa',
    'id_pkbm',
    'jenis_berkas',
    'mode_unggah',
    'nama_file',
    'tipe_mime',
    'hash_file',
    'id_file_drive',
    'status_verifikasi',
    'alasan_tolak',
    'label_pengganti',
    'diperbarui_pada',
  ],
  Berkas_Kolektif: [
    'id',
    'id_pkbm',
    'periode',
    'paket',
    'tingkat',
    'rombel',
    'jenis_berkas',
    'periode_absen',
    'nama_file',
    'tipe_mime',
    'hash_file',
    'id_file_drive',
    'indeks_halaman_ai_json',
    'diperbarui_pada',
  ],
  Batch_Revisi: [
    'token',
    'id_pkbm',
    'dibuat_oleh',
    'dibuat_pada',
    'berlaku_hingga',
    'status',
    'daftar_id_siswa_json',
  ],
  Log_Verifikasi: [
    'id',
    'id_siswa',
    'id_pkbm',
    'verifikator',
    'status_sebelumnya',
    'status_baru',
    'catatan',
    'dibuat_pada',
  ],
  Pengaturan_Aplikasi: ['kunci', 'nilai'],
};

const OLD_ENGLISH_SHEETS = [
  'pkbm_accounts',
  'students',
  'student_documents',
  'collective_documents',
  'revision_batches',
  'verification_logs',
  'app_settings',
  'Sheet1',
];

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    rootFolderId: props.getProperty('ROOT_DRIVE_FOLDER_ID') || DEFAULT_ROOT_FOLDER_ID,
    secretKey: props.getProperty('GAS_SECRET_KEY') || DEFAULT_SECRET_KEY,
    spreadsheetId: props.getProperty('SPREADSHEET_ID') || '',
  };
}

function getRootFolder_() {
  const cfg = getConfig_();
  return DriveApp.getFolderById(cfg.rootFolderId);
}

function getOrCreateSubfolder_(parent, name) {
  const safeName = String(name || 'Umum').replace(/[\\/:*?"<>|]/g, '_').trim();
  const iter = parent.getFoldersByName(safeName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parent.createFolder(safeName);
}

function getOrCreateFolderPath_(parts) {
  let current = getRootFolder_();
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]) {
      current = getOrCreateSubfolder_(current, parts[i]);
    }
  }
  return current;
}

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      // Lanjut cari di folder induk
    }
  }

  const root = getRootFolder_();
  const files = root.getFilesByName(DB_SPREADSHEET_NAME);
  let ss;
  if (files.hasNext()) {
    ss = SpreadsheetApp.open(files.next());
  } else {
    ss = SpreadsheetApp.create(DB_SPREADSHEET_NAME);
    const file = DriveApp.getFileById(ss.getId());
    file.moveTo(root);
  }
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

/**
 * Jalankan fungsi ini 1 kali dari editor Apps Script untuk membuat/memperbarui 8 Sheet berbahasa Indonesia.
 */
function setupDatabase() {
  const ss = getOrCreateSpreadsheet_();
  const sheetNames = Object.keys(SHEETS_SCHEMA);

  sheetNames.forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    const headers = SHEETS_SCHEMA[name];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else if (name === 'Akun_PKBM') {
      // Pastikan kolom nama_operator ada jika sheet Akun_PKBM versi sebelumnya sudah terbentuk
      const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      if (existingHeaders.indexOf('nama_operator') === -1) {
        const rows = readSheetObjects_(ss, 'Akun_PKBM');
        writeSheetObjects_(ss, 'Akun_PKBM', rows);
      }
    }
  });

  // Bersihkan tab lama berbahasa Inggris / Sheet1 jika ada
  OLD_ENGLISH_SHEETS.forEach(function (oldName) {
    const oldSheet = ss.getSheetByName(oldName);
    if (oldSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(oldSheet);
    }
  });

  // Isi default Pengaturan_Aplikasi jika kosong
  const settingsSheet = ss.getSheetByName('Pengaturan_Aplikasi');
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow(['min_attendance_pct', '50']);
    settingsSheet.appendRow(['active_period', '2026_Tahap_1']);
  }

  return { ok: true, spreadsheetId: ss.getId(), url: ss.getUrl() };
}

function readSheetObjects_(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    let hasValue = false;
    for (let j = 0; j < headers.length; j++) {
      const val = data[i][j];
      if (val !== '' && val !== null && val !== undefined) hasValue = true;
      obj[headers[j]] = val;
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

function writeSheetObjects_(ss, sheetName, objects) {
  let sheet = ss.getSheetByName(sheetName);
  const headers = SHEETS_SCHEMA[sheetName];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clearContents();
  const rows = [headers];
  (objects || []).forEach(function (obj) {
    const row = headers.map(function (h) {
      const val = obj[h];
      if (val === undefined || val === null) return '';
      if (typeof val === 'object') return JSON.stringify(val);
      return val;
    });
    rows.push(row);
  });
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

/**
 * Update atomik 1 baris siswa + dokumen siswa tersebut + append 1 baris log verifikasi
 * agar aman saat banyak staf PUD DIKMAS memverifikasi bersamaan (multi-person).
 */
function upsertSingleRowById_(ss, sheetName, idField, rowObj) {
  const sheet = ss.getSheetByName(sheetName);
  const headers = SHEETS_SCHEMA[sheetName];
  const values = headers.map(function (h) {
    const val = rowObj[h];
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return val;
  });

  const data = sheet.getDataRange().getValues();
  const idColIdx = data[0].indexOf(idField);
  let targetRow = -1;
  if (idColIdx >= 0) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idColIdx]) === String(rowObj[idField])) {
        targetRow = i + 1;
        break;
      }
    }
  }

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([values]);
  } else {
    sheet.appendRow(values);
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return jsonResponse_({
    ok: true,
    service: 'Backend Verval BOSP Kesetaraan (Bidang PUD DIKMAS)',
    rootFolderId: getConfig_().rootFolderId,
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const cfg = getConfig_();

    if (payload.secret !== cfg.secretKey) {
      return jsonResponse_({ ok: false, error: 'Kunci rahasia (GAS_SECRET_KEY) tidak valid' });
    }

    const action = payload.action;

    if (action === 'getState') {
      const ss = getOrCreateSpreadsheet_();
      setupDatabase();
      return jsonResponse_({
        ok: true,
        data: {
          'Master PKBM': readSheetObjects_(ss, 'Master PKBM'),
          Akun_PKBM: readSheetObjects_(ss, 'Akun_PKBM'),
          Data_Siswa: readSheetObjects_(ss, 'Data_Siswa'),
          Berkas_Siswa: readSheetObjects_(ss, 'Berkas_Siswa'),
          Berkas_Kolektif: readSheetObjects_(ss, 'Berkas_Kolektif'),
          Batch_Revisi: readSheetObjects_(ss, 'Batch_Revisi'),
          Log_Verifikasi: readSheetObjects_(ss, 'Log_Verifikasi'),
          Pengaturan_Aplikasi: readSheetObjects_(ss, 'Pengaturan_Aplikasi'),
        },
      });
    }

    if (action === 'getFileBase64') {
      const file = DriveApp.getFileById(payload.fileId);
      const blob = file.getBlob();
      return jsonResponse_({
        ok: true,
        mimeType: blob.getContentType(),
        fileName: file.getName(),
        base64: Utilities.base64Encode(blob.getBytes()),
      });
    }

    // LockService untuk semua operasi tulis agar aman dari bentrokan multi-person & banyak PKBM
    lock.waitLock(25000);

    if (action === 'patchStudentVerification') {
      const ss = getOrCreateSpreadsheet_();
      setupDatabase();
      if (payload.studentRow) {
        upsertSingleRowById_(ss, 'Data_Siswa', 'id', payload.studentRow);
      }
      if (Array.isArray(payload.documentRows)) {
        payload.documentRows.forEach(function (docRow) {
          upsertSingleRowById_(ss, 'Berkas_Siswa', 'id', docRow);
        });
      }
      if (payload.logRow) {
        upsertSingleRowById_(ss, 'Log_Verifikasi', 'id', payload.logRow);
      }
      return jsonResponse_({ ok: true });
    }

    if (action === 'saveState') {
      const ss = getOrCreateSpreadsheet_();
      setupDatabase();
      const tables = payload.data || {};
      Object.keys(SHEETS_SCHEMA).forEach(function (sheetName) {
        if (tables[sheetName] !== undefined) {
          writeSheetObjects_(ss, sheetName, tables[sheetName]);
        }
      });
      return jsonResponse_({ ok: true });
    }

    if (action === 'uploadFile') {
      const folder = getOrCreateFolderPath_(payload.folderParts || ['Umum']);

      if (payload.replaceFileId) {
        try {
          DriveApp.getFileById(payload.replaceFileId).setTrashed(true);
        } catch (err) {
          // Abaikan jika file lama sudah dihapus
        }
      }

      const existing = folder.getFilesByName(payload.fileName);
      while (existing.hasNext()) {
        existing.next().setTrashed(true);
      }

      const bytes = Utilities.base64Decode(payload.base64);
      const blob = Utilities.newBlob(bytes, payload.mimeType || 'application/octet-stream', payload.fileName);
      const created = folder.createFile(blob);

      return jsonResponse_({
        ok: true,
        fileId: created.getId(),
        fileName: created.getName(),
        mimeType: created.getMimeType(),
      });
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}
