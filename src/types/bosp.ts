export type PaketType = 'A' | 'B' | 'C';

export type DocType =
  | 'FORM_PENDAFTARAN'
  | 'KK'
  | 'AKTA'
  | 'IJAZAH'
  | 'BUKU_INDUK'
  | 'DAFTAR_HADIR';

export const DOC_META: Record<
  DocType,
  {
    code: string;
    label: string;
    shortLabel: string;
    filePrefix: string;
    supportsCollective: boolean;
    supportsMultiPagePdf: boolean;
    shortcutKey: string;
  }
> = {
  FORM_PENDAFTARAN: {
    code: 'FORM_PENDAFTARAN',
    label: 'Formulir Pendaftaran',
    shortLabel: 'Form Daftar',
    filePrefix: '01_Form_Pendaftaran',
    supportsCollective: false,
    supportsMultiPagePdf: true,
    shortcutKey: '1',
  },
  KK: {
    code: 'KK',
    label: 'Kartu Keluarga (KK)',
    shortLabel: 'KK',
    filePrefix: '02_KK',
    supportsCollective: false,
    supportsMultiPagePdf: false,
    shortcutKey: '2',
  },
  AKTA: {
    code: 'AKTA',
    label: 'Akta Kelahiran',
    shortLabel: 'Akta',
    filePrefix: '03_Akta_Kelahiran',
    supportsCollective: false,
    supportsMultiPagePdf: false,
    shortcutKey: '3',
  },
  IJAZAH: {
    code: 'IJAZAH',
    label: 'Ijazah Jenjang Sebelumnya',
    shortLabel: 'Ijazah',
    filePrefix: '04_Ijazah_Sebelumnya',
    supportsCollective: false,
    supportsMultiPagePdf: true,
    shortcutKey: '4',
  },
  BUKU_INDUK: {
    code: 'BUKU_INDUK',
    label: 'Buku Induk Siswa',
    shortLabel: 'Buku Induk',
    filePrefix: '05_Buku_Induk',
    supportsCollective: true,
    supportsMultiPagePdf: true,
    shortcutKey: '5',
  },
  DAFTAR_HADIR: {
    code: 'DAFTAR_HADIR',
    label: 'Daftar Hadir / Presensi',
    shortLabel: 'Daftar Hadir',
    filePrefix: '06_Daftar_Hadir',
    supportsCollective: true,
    supportsMultiPagePdf: true,
    shortcutKey: '6',
  },
};

export const ALL_DOC_TYPES: DocType[] = [
  'FORM_PENDAFTARAN',
  'KK',
  'AKTA',
  'IJAZAH',
  'BUKU_INDUK',
  'DAFTAR_HADIR',
];

export type BospStatus =
  | 'DRAFT'
  | 'PENDING_AI'
  | 'READY_TO_VERIFY'
  | 'REVISION_REQUESTED'
  | 'VALID_BOSP'
  | 'TMS_REJECTED';

export type DocVerificationStatus = 'PENDING' | 'VALID' | 'REJECTED';

export type UploadMode = 'PER_SISWA' | 'KOLEKTIF';

export interface PkbmAccount {
  id: string;
  nama_pkbm: string;
  username: string;
  npsn: string;
  password_hash: string;
  display_initial_password: string; // Terlihat admin saat default NPSN atau hasil reset/set admin
  must_change_password: boolean;
  kecamatan: string;
  nama_operator: string;
  wa_operator: string;
  is_locked: boolean;
  updated_at: string;
}

export interface SubstituteDocs {
  skpi_ijazah?: boolean;
  suket_lahir_dewasa?: boolean;
  catatan?: string;
}

export interface ConfidenceField {
  nilai: string | null;
  confidence: 'jelas' | 'kurang_jelas' | 'tidak_terbaca';
}

export interface AiValidationResult {
  mode: 'GEMINI' | 'SIMULATOR';
  processed_at: string;
  kualitas_dokumen: Record<
    'form_pendaftaran' | 'kk' | 'akta' | 'ijazah' | 'buku_induk' | 'daftar_hadir',
    'jelas' | 'kurang_jelas' | 'tidak_terbaca' | 'tidak_dilampirkan' | 'tidak_wajib_paket_a'
  > & { catatan_kualitas: string };
  data_ekstraksi: {
    nomor_kk: ConfidenceField;
    nik_siswa: ConfidenceField;
    nisn: ConfidenceField;
    nama_form_pendaftaran: ConfidenceField;
    nama_kk: ConfidenceField;
    nama_akta: ConfidenceField;
    nama_ijazah: ConfidenceField;
    nama_buku_induk: ConfidenceField;
    tempat_lahir: ConfidenceField;
    tanggal_lahir: ConfidenceField;
    jenis_kelamin: ConfidenceField;
    nama_ibu_kandung: ConfidenceField;
    alamat_singkat: ConfidenceField;
    tanggal_daftar_form: ConfidenceField;
    tanda_tangan_form: boolean;
    jenjang_ijazah_sebelumnya: ConfidenceField;
    nomor_ijazah_sebelumnya: ConfidenceField;
    nomor_induk_pkbm: ConfidenceField;
    tanggal_masuk_pkbm: ConfidenceField;
  };
  analisis_kehadiran: {
    nama_ditemukan_di_absen: boolean;
    periode_terbaca: string;
    total_pertemuan_tercatat: number;
    jumlah_hadir: number;
    jumlah_tidak_hadir: number;
    persentase_hadir: number;
    indikasi_janggal: string | null;
  };
  hasil_validasi_silang: {
    is_identitas_konsisten: boolean;
    is_jenjang_ijazah_sesuai: boolean;
    is_tercatat_buku_induk: boolean;
    is_aktif_daftar_hadir: boolean;
    skor_kelayakan_otomatis: number;
    daftar_anomali: string[];
  };
}

export interface Student {
  id: string;
  pkbm_id: string;
  period: string;
  paket: PaketType;
  tingkat: string;
  rombel: string;
  nama: string;
  nisn: string;
  nik: string;
  no_kk: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  jenis_kelamin: 'L' | 'P' | '';
  nama_ibu: string;
  alamat_singkat: string;
  bosp_status: BospStatus;
  attendance_pct: number | null;
  substitute_docs: SubstituteDocs;
  ai_result: AiValidationResult | null;
  anomaly_flags: string[];
  verifier_notes: string;
  updated_at: string;
}

export interface StudentDocument {
  id: string;
  student_id: string;
  pkbm_id: string;
  doc_type: DocType;
  upload_mode: UploadMode | 'PDF_GABUNGAN';
  file_name: string;
  mime_type: string;
  file_hash: string;
  gdrive_file_id: string; // ID Drive atau local file ID
  verification_status: DocVerificationStatus;
  rejection_reason: string;
  substitute_label: string;
  updated_at: string;
}

export interface CollectiveDocument {
  id: string;
  pkbm_id: string;
  period: string;
  paket: PaketType | 'SEMUA';
  tingkat: string; // 'SEMUA' atau tingkat tertentu
  rombel: string;
  doc_type: 'BUKU_INDUK' | 'DAFTAR_HADIR';
  periode_absen: string;
  file_name: string;
  mime_type: string;
  file_hash: string;
  gdrive_file_id: string;
  ai_page_index: Record<string, number>;
  updated_at: string;
}

export interface RevisionBatch {
  token: string;
  pkbm_id: string;
  created_by: string;
  created_at: string;
  expires_at: string;
  status: 'OPEN' | 'SUBMITTED' | 'CLOSED';
  student_ids: string[];
}

export interface VerificationLog {
  id: string;
  student_id: string;
  pkbm_id: string;
  verifier_username: string;
  prev_status: string;
  new_status: string;
  notes: string;
  created_at: string;
}

export interface AppSettings {
  min_attendance_pct: number;
  active_period: string;
  available_periods: string[];
}

export interface DatabaseState {
  pkbm_accounts: PkbmAccount[];
  students: Student[];
  student_documents: StudentDocument[];
  collective_documents: CollectiveDocument[];
  revision_batches: RevisionBatch[];
  verification_logs: VerificationLog[];
  app_settings: AppSettings;
}

export interface SessionPayload {
  role: 'ADMIN' | 'PKBM';
  username: string;
  pkbmId?: string;
  namaPkbm?: string;
  mustChangePassword?: boolean;
  exp: number;
}
