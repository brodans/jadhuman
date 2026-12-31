import { db } from './firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { ADMIN_MENU, ADMIN_PAGES, NEW_ADMIN_TABS, newAdminPermissions, type NewAdminTab } from '../admin/data/menu';
import { callAuthApi } from './authApi';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type UserRole = 'admin' | 'user';

export interface TabPermissions extends Record<NewAdminTab, boolean> {
  tabLogin: boolean;  // Always true for all users (enforced in code)
  tabAbsen: boolean;
  tabLog: boolean;
  tabInputAktivitas: boolean;
  tabAktivitas: boolean;
  tabReview: boolean;
  tabIzin: boolean;
  tabPengajuanIzin: boolean;
  tabLogPresensiInstansi: boolean;
  tabDatabase: boolean;
  tabUnor: boolean;
  tabReport: boolean;
  tabAutomasi: boolean;
  tabKendalaPresensi: boolean;
  tabKendalaProduktivitas: boolean;
  tabIzinPenugasanAdmin: boolean;
  tabKehadiranKegiatan: boolean;
  tabSkorSkp: boolean;
  tabSkorHukumanDisiplin: boolean;
  tabLogPresensiTerkini: boolean;
  tabLogLengkap: boolean;
  reportPerPegawai: boolean;
  reportPerPegawaiAktivitas: boolean;
  reportSkorPerInstansi: boolean;
  reportAktivitasPerInstansi: boolean;
  reportRekapTppAktivitas: boolean;
  /** Izinkan user mencari & memilih pegawai lain saat submit presensi/aktivitas */
  allowSearchPegawai: boolean;
  /** Izinkan user mencari pegawai di Database Pegawai */
  allowSearchDatabase: boolean;
  /** Izinkan user mencari lokasi/unit di Struktur Instansi */
  allowSearchUnor: boolean;
  /** Izinkan user mencari & memilih pegawai lain di History Presensi */
  allowSearchPresensi: boolean;
  /** Izinkan user mencari & memilih pegawai lain di History Produktivitas */
  allowSearchProduktivitas: boolean;
  /** Izinkan user mencari & memilih pegawai lain di Review Produktivitas */
  allowSearchReview: boolean;
  /** Izinkan user mencari & memilih pegawai lain di History Izin */
  allowSearchIzin: boolean;
  /** Izinkan user mencari & memilih pegawai/instansi lain di Menu Laporan */
  allowSearchLaporan: boolean;
  /** Izinkan user mencari nama pegawai & mengganti instansi di History Presensi Instansi */
  allowSearchInstansi: boolean;
  /** Izinkan user mencari & memilih pegawai di Kendala Presensi */
  allowSearchKendalaPresensi: boolean;
  /** Izinkan user mencari & memilih pegawai di Kendala Produktivitas */
  allowSearchKendalaProduktivitas: boolean;
  /** Izinkan user mencari & memilih pegawai di Kehadiran Kegiatan */
  allowSearchIzinPenugasanAdmin: boolean;
  allowSearchKehadiranKegiatan: boolean;
  /** Izinkan user mencari & memilih pegawai di Skor SKP */
  allowSearchSkorSkp: boolean;
  /** Izinkan user mencari & memilih pegawai di Skor Hukuman Disiplin */
  allowSearchSkorHukumanDisiplin: boolean;
  /** Izinkan user edit NIP & password di Beranda (jika false = view-only mode) */
  allowEditLoginCredentials: boolean;
}

/** Profil akun. Password hanya ada di Firebase Auth. */
export interface UserAccountSafe {
  id: string;                 // sama dengan uid Firebase Auth
  username: string;           // lowercase, sanitized
  role: UserRole;
  displayName: string;
  permissions: TabPermissions;
  createdAt: number;
  updatedAt: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const USERS_COLLECTION = 'jadhuman_users';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export const DEFAULT_ADMIN_PERMISSIONS: TabPermissions = {
  tabLogin: true, tabAbsen: true, tabLog: true,
  tabInputAktivitas: true, tabAktivitas: true, tabReview: true,
  tabIzin: true, tabPengajuanIzin: true, tabLogPresensiInstansi: true, tabDatabase: true,
  tabUnor: true, tabReport: true, tabAutomasi: true, tabKendalaPresensi: true, tabKendalaProduktivitas: true, tabIzinPenugasanAdmin: true, tabKehadiranKegiatan: true, tabSkorSkp: true, tabSkorHukumanDisiplin: true,
  tabLogPresensiTerkini: true, tabLogLengkap: true,
  reportPerPegawai: true, reportPerPegawaiAktivitas: true,
  reportSkorPerInstansi: true, reportAktivitasPerInstansi: true,
  reportRekapTppAktivitas: true,
  allowSearchPegawai: true,
  allowSearchDatabase: true,
  allowSearchUnor: true,
  allowSearchPresensi: true,
  allowSearchProduktivitas: true,
  allowSearchReview: true,
  allowSearchIzin: true,
  allowSearchLaporan: true,
  allowSearchInstansi: true,
  allowSearchKendalaPresensi: true,
  allowSearchKendalaProduktivitas: true,
  allowSearchIzinPenugasanAdmin: true,
  allowSearchKehadiranKegiatan: true,
  allowSearchSkorSkp: true,
  allowSearchSkorHukumanDisiplin: true,
  allowEditLoginCredentials: true,
  ...newAdminPermissions(true),
};

export const DEFAULT_USER_PERMISSIONS: TabPermissions = {
  tabLogin: true, tabAbsen: true, tabLog: true,
  tabInputAktivitas: true, tabAktivitas: true, tabReview: true,
  tabIzin: true, tabPengajuanIzin: true, tabLogPresensiInstansi: false, tabDatabase: false,
  tabUnor: false, tabReport: false, tabAutomasi: false, tabKendalaPresensi: true, tabKendalaProduktivitas: true, tabIzinPenugasanAdmin: true, tabKehadiranKegiatan: true, tabSkorSkp: true, tabSkorHukumanDisiplin: true,
  tabLogPresensiTerkini: true, tabLogLengkap: true,
  reportPerPegawai: false, reportPerPegawaiAktivitas: false,
  reportSkorPerInstansi: false, reportAktivitasPerInstansi: false,
  reportRekapTppAktivitas: false,
  allowSearchPegawai: false,
  allowSearchDatabase: false,
  allowSearchUnor: false,
  allowSearchPresensi: false,
  allowSearchProduktivitas: false,
  allowSearchReview: false,
  allowSearchIzin: false,
  allowSearchLaporan: false,
  allowSearchInstansi: false,
  allowSearchKendalaPresensi: false,
  allowSearchKendalaProduktivitas: false,
  allowSearchIzinPenugasanAdmin: false,
  allowSearchKehadiranKegiatan: false,
  allowSearchSkorSkp: false,
  allowSearchSkorHukumanDisiplin: false,
  allowEditLoginCredentials: false,  // Default: user tidak bisa edit credentials
  ...newAdminPermissions(false),  // Menu admin baru harus diizinkan satu per satu
};

export function normalizeUserPermissions(raw?: Record<string, unknown>): TabPermissions {
  // Hanya kunci yang dikenal dan bernilai boolean; sisanya memakai bawaan.
  const permissions = Object.fromEntries(Object.entries(DEFAULT_USER_PERMISSIONS).map(([key, fallback]) => {
    const value = raw?.[key];
    return [key, typeof value === 'boolean' ? value : fallback];
  })) as unknown as TabPermissions;
  permissions.tabLogin = true;
  return permissions;
}

export const TAB_PERMISSION_LABELS: Record<keyof TabPermissions, string> = {
  tabLogin: 'Beranda (Selalu Aktif)',
  tabAbsen: 'Submit Presensi',
  tabLog: 'History Presensi',
  tabInputAktivitas: 'Produktivitas Harian',
  tabAktivitas: 'History Produktivitas',
  tabReview: 'Review Produktivitas',
  tabIzin: 'Izin/Cuti',
  tabPengajuanIzin: 'Pengajuan Izin / Cuti',
  tabLogPresensiInstansi: 'History Presensi Instansi',
  tabDatabase: 'Database Pegawai',
  tabUnor: 'Struktur & Lokasi Instansi',
  tabReport: 'Laporan',
  tabAutomasi: 'Automasi Presensi & Produktivitas',
  tabKendalaPresensi: 'Kendala Teknis',
  tabKendalaProduktivitas: 'Kendala Teknis Produktivitas',
  tabIzinPenugasanAdmin: 'Izin / Penugasan / Cuti',
  tabKehadiranKegiatan: 'Kehadiran Kegiatan',
  tabSkorSkp: 'Skor SKP',
  tabSkorHukumanDisiplin: 'Skor Hukuman Disiplin',
  tabLogPresensiTerkini: 'Presensi Terkini',
  tabLogLengkap: 'Log Lengkap',
  reportPerPegawai: 'Laporan Presensi per Pegawai',
  reportPerPegawaiAktivitas: 'Laporan Aktivitas per Pegawai',
  reportSkorPerInstansi: 'Skor Produktivitas per Instansi',
  reportAktivitasPerInstansi: 'Aktivitas per Instansi',
  reportRekapTppAktivitas: 'Rekap TPP Aktivitas',
  allowSearchPegawai: 'Cari & Pilih Pegawai Lain (Presensi/Aktivitas)',
  allowSearchDatabase: 'Cari Pegawai di Database',
  allowSearchUnor: 'Cari Lokasi & Struktur Instansi',
  allowSearchPresensi: 'Cari Nama Pegawai di History Presensi',
  allowSearchProduktivitas: 'Cari Nama Pegawai di History Produktivitas',
  allowSearchReview: 'Cari Nama Pegawai di Review Produktivitas',
  allowSearchIzin: 'Cari Nama Pegawai di History Izin',
  allowSearchLaporan: 'Cari Pegawai & Instansi di Menu Laporan',
  allowSearchInstansi: 'Cari Nama & Ganti Instansi di Presensi Instansi',
  allowSearchKendalaPresensi: 'Cari Pegawai di Kendala Presensi',
  allowSearchKendalaProduktivitas: 'Cari Pegawai di Kendala Produktivitas',
  allowSearchIzinPenugasanAdmin: 'Cari Pegawai di Izin Penugasan (Admin Web)',
  allowSearchKehadiranKegiatan: 'Cari Pegawai di Kehadiran Kegiatan',
  allowSearchSkorSkp: 'Cari Pegawai di Skor SKP',
  allowSearchSkorHukumanDisiplin: 'Cari Pegawai di Skor Hukuman Disiplin',
  allowEditLoginCredentials: 'Edit NIP & Password di Beranda',
  ...Object.fromEntries(NEW_ADMIN_TABS.map(tab => [tab, ADMIN_PAGES[tab].label])) as Record<NewAdminTab, string>,
};

export const SEARCH_PERMISSION_BY_TAB: Partial<Record<keyof TabPermissions, keyof TabPermissions>> = {
  tabAbsen: 'allowSearchPegawai',
  tabInputAktivitas: 'allowSearchPegawai',
  tabLog: 'allowSearchPresensi',
  tabAktivitas: 'allowSearchProduktivitas',
  tabReview: 'allowSearchReview',
  tabIzin: 'allowSearchIzin',
  tabLogPresensiInstansi: 'allowSearchInstansi',
  tabDatabase: 'allowSearchDatabase',
  tabUnor: 'allowSearchUnor',
  tabReport: 'allowSearchLaporan',
  tabKendalaPresensi: 'allowSearchKendalaPresensi',
  tabKendalaProduktivitas: 'allowSearchKendalaProduktivitas',
  tabIzinPenugasanAdmin: 'allowSearchIzinPenugasanAdmin',
  tabKehadiranKegiatan: 'allowSearchKehadiranKegiatan',
  tabSkorSkp: 'allowSearchSkorSkp',
  tabSkorHukumanDisiplin: 'allowSearchSkorHukumanDisiplin',
};

/** parent: menu yang harus aktif agar sub-fiturnya terpakai. */
export const PERMISSION_GROUPS: { label: string; keys: (keyof TabPermissions)[]; parent?: keyof TabPermissions }[] = [
  {
    label: 'Menu Utama',
    keys: ['tabLogin','tabAbsen','tabLog','tabInputAktivitas','tabAktivitas','tabReview','tabIzin','tabLogPresensiInstansi','tabDatabase','tabUnor','tabReport','tabAutomasi'],
  },
  { label: 'Fitur Admin', keys: ADMIN_MENU.filter(entry => typeof entry === 'string') },
  ...ADMIN_MENU.flatMap(entry => typeof entry === 'string' ? [] : [{ label: `Fitur Admin: ${entry.label}`, keys: entry.children }]),
  {
    label: 'Sub-fitur: History Presensi',
    keys: ['tabLogPresensiTerkini', 'tabLogLengkap'],
    parent: 'tabLog',
  },
  {
    label: 'Sub-fitur: Izin/Cuti',
    keys: ['tabPengajuanIzin'],
    parent: 'tabIzin',
  },
  {
    label: 'Sub-fitur: Laporan',
    keys: ['reportPerPegawai','reportPerPegawaiAktivitas','reportSkorPerInstansi','reportAktivitasPerInstansi','reportRekapTppAktivitas'],
    parent: 'tabReport',
  },
  {
    label: 'Pengaturan Beranda',
    keys: ['allowEditLoginCredentials'],
  },
];

// ---------------------------------------------------------------------------
// Input validation helpers
// ---------------------------------------------------------------------------

export function validatePassword(password: string, label = 'Password'): void {
  if (!password || password.length < 4) throw new Error(`${label} minimal 4 karakter.`);
  if (password.length > 128) throw new Error(`${label} terlalu panjang (maks 128 karakter).`);
}

/** Strip semua HTML/script injection chars dari string umum */
export function sanitizeString(val: string, maxLen = 256): string {
  if (!val || typeof val !== 'string') return '';
  return val
    .replace(/[<>"'`\\;]/g, '')
    .trim()
    .substring(0, maxLen);
}

// ---------------------------------------------------------------------------
// CRUD akun (khusus admin). Perubahan lewat /api/auth karena butuh Firebase Admin.
// ---------------------------------------------------------------------------

export async function fetchAllUsers(): Promise<UserAccountSafe[]> {
  const snap = await getDocs(query(collection(db, USERS_COLLECTION), where('role', '==', 'user')));
  return snap.docs.map(item => {
    const data = item.data();
    return {
      id: item.id,
      username: data.username,
      displayName: data.displayName || data.username,
      role: 'user',
      permissions: normalizeUserPermissions(data.permissions),
      createdAt: data.createdAt || 0,
      updatedAt: data.updatedAt || 0,
    };
  });
}

export async function createUserAccount(username: string, password: string, permissions: TabPermissions): Promise<void> {
  await callAuthApi('createUser', { username, password, permissions });
}

export async function updateUserAccount(
  id: string,
  updates: { username?: string; password?: string; permissions?: TabPermissions }
): Promise<void> {
  await callAuthApi('updateUser', { id, ...updates });
}

export async function deleteUserAccount(id: string): Promise<void> {
  await callAuthApi('deleteUser', { id });
}
