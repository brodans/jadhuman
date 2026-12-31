import {
  BookOpen, Briefcase, Building2, CalendarCheck, CalendarClock, CalendarCog, CalendarDays, ChartColumn, ChartNoAxesColumn, ClipboardCheck, ClipboardList, ClipboardPen, ClipboardX, Clock, ClockAlert,
  FileChartColumn, FileCheck2, FilePenLine, FileSpreadsheet, Fingerprint, Gavel, History, LayoutDashboard, ListChecks, ListTree, Percent, Receipt, Send, Settings, ShieldAlert, ShieldCheck, SlidersHorizontal, Timer, UserCog, Users, Wallet, type LucideIcon,
} from 'lucide-react';

type AdminPage = { label: string; path: string; icon: LucideIcon };

/** Semua halaman Fitur Admin. Kuncinya sekaligus menjadi kunci izin menu. */
export const ADMIN_PAGES = {
  tabDashboardAdmin: { label: 'Dashboard', path: '/dashboard-admin', icon: LayoutDashboard },
  tabMasterPegawai: { label: 'Master Pegawai', path: '/master-pegawai', icon: Users },
  tabMasterInstansi: { label: 'Master Instansi', path: '/master-instansi', icon: Building2 },
  tabLogPresensiAsn: { label: 'Log Presensi ASN', path: '/log-presensi-asn', icon: Fingerprint },
  tabIzinPenugasanAdmin: { label: 'Izin / Penugasan / Cuti', path: '/izin-penugasan-admin', icon: FilePenLine },
  tabKehadiranKegiatan: { label: 'Kehadiran Kegiatan', path: '/kehadiran-kegiatan', icon: CalendarCheck },
  tabPersetujuanKegiatan: { label: 'Persetujuan Kehadiran Kegiatan', path: '/persetujuan-kehadiran-kegiatan', icon: ClipboardCheck },
  tabKendalaPresensi: { label: 'Kendala Teknis', path: '/kendala-presensi', icon: ClockAlert },
  tabDaftarKendala: { label: 'Daftar Kendala Teknis', path: '/daftar-kendala-teknis', icon: ListChecks },
  tabKendalaProduktivitas: { label: 'Kendala Teknis Produktivitas', path: '/kendala-produktivitas', icon: ClipboardX },
  tabVerifikasiKinerja: { label: 'Verifikasi Kinerja Pegawai', path: '/verifikasi-kinerja-pegawai', icon: FileCheck2 },
  tabSettingTupoksi: { label: 'Setting Tupoksi', path: '/setting-tupoksi', icon: ClipboardList },
  tabSkorSkp: { label: 'Skor SKP', path: '/skor-skp', icon: ChartNoAxesColumn },
  tabSkorHukumanDisiplin: { label: 'Skor Hukuman Disiplin', path: '/skor-hukuman-disiplin', icon: Gavel },
  tabJenisShift: { label: 'Jenis Jam Shift', path: '/jenis-jam-shift', icon: Timer },
  tabRoster: { label: 'Sistem Shift', path: '/sistem-shift', icon: CalendarClock },
  tabRoleJamKerja: { label: 'Role Jam Kerja', path: '/role-jam-kerja', icon: Clock },
  tabUserAdmin: { label: 'User', path: '/user-admin', icon: UserCog },
  tabRoleAdmin: { label: 'Role', path: '/role-admin', icon: ShieldCheck },
  tabMenuAdmin: { label: 'Menu', path: '/menu-admin', icon: ListTree },
  tabLogAktivitas: { label: 'Log Aktivitas', path: '/log-aktivitas', icon: History },
  tabPanduan: { label: 'Panduan & Informasi', path: '/panduan-informasi', icon: BookOpen },
  tabSettingAplikasi: { label: 'Setting Aplikasi', path: '/setting-aplikasi', icon: SlidersHorizontal },
  tabSettingTpp: { label: 'Setting TPP', path: '/setting-tpp', icon: Wallet },
  tabSettingPajak: { label: 'Setting Pajak', path: '/setting-pajak', icon: Receipt },
  tabHariLibur: { label: 'Setting Hari Libur', path: '/setting-hari-libur', icon: CalendarDays },
  tabRekapKehadiranAsn: { label: 'Kehadiran per ASN', path: '/rekap-kehadiran-asn', icon: CalendarCheck },
  tabRekapProduktivitasAsn: { label: 'Produktivitas per ASN', path: '/rekap-produktivitas-asn', icon: Briefcase },
  tabRekapKehadiranInstansi: { label: 'Kehadiran Instansi', path: '/rekap-kehadiran-instansi', icon: Building2 },
  tabRekapKecurangan: { label: 'Kecurangan', path: '/rekap-kecurangan', icon: ShieldAlert },
  tabRekapDetailWaktu: { label: 'Detail Waktu', path: '/rekap-detail-waktu', icon: Clock },
  tabProsentaseDisiplin: { label: 'Prosentase Disiplin Kerja', path: '/prosentase-disiplin-kerja', icon: Percent },
  tabProsentaseProduktivitas: { label: 'Prosentase Produktivitas', path: '/prosentase-produktivitas', icon: ChartColumn },
  tabPembayaranTpp: { label: 'Pembayaran TPP', path: '/pembayaran-tpp', icon: Wallet },
  tabPembayaranSemua: { label: 'Pembayaran Semua Unit Kerja', path: '/pembayaran-semua-unit-kerja', icon: FileSpreadsheet },
  tabPosting: { label: 'Posting', path: '/posting-laporan', icon: Send },
} satisfies Record<string, AdminPage>;

export type AdminTab = keyof typeof ADMIN_PAGES;
export const ADMIN_TABS = Object.keys(ADMIN_PAGES) as AdminTab[];

/** Tab yang sudah punya izin sendiri sebelum menu admin dilengkapi. */
type EarlierTab = 'tabIzinPenugasanAdmin' | 'tabKehadiranKegiatan' | 'tabKendalaPresensi' | 'tabKendalaProduktivitas' | 'tabSkorSkp' | 'tabSkorHukumanDisiplin';
export type NewAdminTab = Exclude<AdminTab, EarlierTab>;
const EARLIER: readonly AdminTab[] = ['tabIzinPenugasanAdmin', 'tabKehadiranKegiatan', 'tabKendalaPresensi', 'tabKendalaProduktivitas', 'tabSkorSkp', 'tabSkorHukumanDisiplin'];
export const NEW_ADMIN_TABS = ADMIN_TABS.filter((tab): tab is NewAdminTab => !EARLIER.includes(tab));
export const newAdminPermissions = (allowed: boolean) => Object.fromEntries(NEW_ADMIN_TABS.map(tab => [tab, allowed])) as Record<NewAdminTab, boolean>;

/** Susunan menu Fitur Admin, mengikuti web admin Webadmin. */
export const ADMIN_MENU: (AdminTab | { key: string; label: string; icon: LucideIcon; children: AdminTab[] })[] = [
  'tabDashboardAdmin',
  'tabMasterPegawai',
  'tabMasterInstansi',
  'tabLogPresensiAsn',
  { key: 'admin-kehadiran', label: 'Setting Kehadiran', icon: CalendarCheck, children: ['tabIzinPenugasanAdmin', 'tabKehadiranKegiatan', 'tabPersetujuanKegiatan', 'tabKendalaPresensi', 'tabDaftarKendala'] },
  { key: 'admin-produktivitas', label: 'Setting Produktivitas', icon: ClipboardPen, children: ['tabKendalaProduktivitas', 'tabVerifikasiKinerja', 'tabSettingTupoksi'] },
  { key: 'admin-skor', label: 'Setting Skor', icon: ChartNoAxesColumn, children: ['tabSkorSkp', 'tabSkorHukumanDisiplin'] },
  { key: 'admin-shift', label: 'Setting Jam Shift', icon: CalendarCog, children: ['tabJenisShift', 'tabRoster', 'tabRoleJamKerja'] },
  { key: 'admin-sistem', label: 'Setting Sistem', icon: Settings, children: ['tabUserAdmin', 'tabRoleAdmin', 'tabMenuAdmin', 'tabLogAktivitas', 'tabPanduan', 'tabSettingAplikasi', 'tabSettingTpp', 'tabSettingPajak', 'tabHariLibur'] },
  { key: 'admin-rekap', label: 'Rekapitulasi', icon: FileChartColumn, children: ['tabRekapKehadiranAsn', 'tabRekapProduktivitasAsn', 'tabRekapKehadiranInstansi', 'tabRekapKecurangan', 'tabRekapDetailWaktu'] },
  { key: 'admin-laporan', label: 'Laporan dan Posting', icon: FileSpreadsheet, children: ['tabProsentaseDisiplin', 'tabProsentaseProduktivitas', 'tabPembayaranTpp', 'tabPembayaranSemua', 'tabPosting'] },
];
