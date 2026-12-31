import React, { Suspense, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { 
  Home, Camera, FileText, Activity, FileCheck, Database as DatabaseIcon, 
  Menu, Moon, Sun, ChevronLeft, ChevronRight, LogOut, X,
  Edit3, BarChart3, Building2, Network, MapPin, Bot, Settings, KeyRound, Code2, Shield, Fingerprint
} from 'lucide-react';
import AdminPeacockIcon from './components/icons/AdminPeacockIcon';
import { useDarkMode } from './hooks/useDarkMode';
import { useBackButton } from './hooks/useBackButton';
import { AppProvider, useAppContext } from './context/AppContext';
import LoginServer from './pages/LoginServer';
import { ADMIN_MENU, ADMIN_PAGES, ADMIN_TABS, type AdminTab } from './admin/data/menu';
import SidebarMenu, { type SidebarEntry } from './components/SidebarMenu';

type PageModule = { default: React.ComponentType };
const dataPage = (name: keyof typeof import('./admin/pages/DataPages')) => (): Promise<PageModule> => import('./admin/pages/DataPages').then(pages => ({ default: pages[name] }));
const reportPage = (name: keyof typeof import('./admin/pages/ReportPages')) => (): Promise<PageModule> => import('./admin/pages/ReportPages').then(pages => ({ default: pages[name] }));
const pageImporters = {
  tabAbsen: () => import('./pages/Presensi'),
  tabLog: () => import('./pages/LogPresensi'),
  tabInputAktivitas: () => import('./pages/Produktivitas'),
  tabAktivitas: () => import('./pages/LogProduktivitas'),
  tabIzin: () => import('./pages/Izin'),
  tabLogPresensiInstansi: () => import('./pages/LogPresensiInstansi'),
  tabReview: () => import('./pages/ReviewProduktivitas'),
  tabDatabase: () => import('./pages/Database'),
  tabUnor: () => import('./pages/Unor'),
  tabLokasi: () => import('./pages/Lokasi'),
  tabReport: () => import('./pages/Laporan'),
  tabAutomasi: () => import('./pages/Automasi'),
  tabDashboardAdmin: () => import('./admin/pages/Dashboard'),
  tabMasterPegawai: dataPage('MasterPegawai'),
  tabMasterInstansi: dataPage('MasterInstansi'),
  tabLogPresensiAsn: dataPage('LogPresensiAsn'),
  tabIzinPenugasanAdmin: dataPage('IzinPenugasanCuti'),
  tabKehadiranKegiatan: dataPage('KehadiranKegiatan'),
  tabPersetujuanKegiatan: dataPage('PersetujuanKegiatan'),
  tabKendalaPresensi: dataPage('KendalaTeknis'),
  tabDaftarKendala: dataPage('DaftarKendala'),
  tabKendalaProduktivitas: dataPage('KendalaProduktivitas'),
  tabVerifikasiKinerja: dataPage('VerifikasiKinerja'),
  tabSettingTupoksi: dataPage('SettingTupoksi'),
  tabSkorSkp: dataPage('SkorSkp'),
  tabSkorHukumanDisiplin: dataPage('SkorHukuman'),
  tabJenisShift: dataPage('JenisShift'),
  tabRoster: () => import('./admin/pages/RosterPage'),
  tabRoleJamKerja: dataPage('RoleJamKerja'),
  tabUserAdmin: dataPage('UserAdmin'),
  tabRoleAdmin: dataPage('RoleAdmin'),
  tabMenuAdmin: () => import('./admin/pages/MenuPage'),
  tabLogAktivitas: dataPage('LogAktivitas'),
  tabPanduan: () => import('./admin/pages/PanduanPage'),
  tabSettingAplikasi: dataPage('SettingAplikasi'),
  tabSettingTpp: dataPage('SettingTpp'),
  tabSettingPajak: dataPage('SettingPajak'),
  tabHariLibur: dataPage('HariLibur'),
  tabRekapKehadiranAsn: reportPage('RekapKehadiranAsn'),
  tabRekapProduktivitasAsn: reportPage('RekapProduktivitasAsn'),
  tabRekapKehadiranInstansi: reportPage('RekapKehadiranInstansi'),
  tabRekapKecurangan: reportPage('RekapKecurangan'),
  tabRekapDetailWaktu: reportPage('RekapDetailWaktu'),
  tabProsentaseDisiplin: reportPage('ProsentaseDisiplin'),
  tabProsentaseProduktivitas: reportPage('ProsentaseProduktivitas'),
  tabPembayaranTpp: reportPage('PembayaranTpp'),
  tabPembayaranSemua: reportPage('PembayaranSemua'),
  tabPosting: () => import('./admin/pages/PostingPage'),
} satisfies Record<AdminTab, () => Promise<PageModule>> & Record<string, () => Promise<PageModule>>;

const pageModuleCache = new Map<string, Promise<PageModule>>();
const loadPageModule = (pageId: string): Promise<PageModule> => {
  const importer = pageImporters[pageId as keyof typeof pageImporters];
  if (!importer) return Promise.reject(new Error(`Halaman ${pageId} tidak tersedia.`));
  const cached = pageModuleCache.get(pageId);
  if (cached) return cached;
  const timeout = new Promise<never>((_, reject) => {
    window.setTimeout(() => reject(new Error('Koneksi lambat, halaman belum termuat. Coba lagi.')), 30000);
  });
  const promise = Promise.race([importer(), timeout]).catch(error => {
    pageModuleCache.delete(pageId);
    throw error;
  });
  pageModuleCache.set(pageId, promise);
  return promise;
};

const LazyPage = React.memo(function LazyPage({ pageId }: { pageId: string }) {
  const module = React.use(loadPageModule(pageId));
  const Component = module.default;
  return <Component />;
});

const lazyPage = (pageId: string): React.ComponentType => () => <LazyPage pageId={pageId} />;
const Presensi = lazyPage('tabAbsen');
const LogPresensi = lazyPage('tabLog');
const Produktivitas = lazyPage('tabInputAktivitas');
const LogProduktivitas = lazyPage('tabAktivitas');
const Izin = lazyPage('tabIzin');
const LogPresensiInstansi = lazyPage('tabLogPresensiInstansi');
const ReviewProduktivitas = lazyPage('tabReview');
const Database = lazyPage('tabDatabase');
const Unor = lazyPage('tabUnor');
const Lokasi = lazyPage('tabLokasi');
const Laporan = lazyPage('tabReport');
const Automasi = lazyPage('tabAutomasi');

import LoginScreen from './components/LoginScreen';
import DeveloperInspector from './components/DeveloperInspector';
import AkunDropdown, { type AkunDropdownItem } from './components/ui/AkunDropdown';
import PullToRefresh from './components/PullToRefresh';
import ConfirmDialog from './components/ui/ConfirmDialog';
import AppLogo from './components/ui/AppLogo';
import { db } from './lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { sendRequest } from './api';
import { decryptPayload } from './lib/encryption';
import { getServerLoginCache, clearServerLoginCache, clearAllServerLoginCaches } from './lib/cacheManager';
import { saveWebNewSession } from './lib/webnewApi';
import { signOutUser, watchProfile } from './lib/auth';
import { pegawaiSearchData } from './lib/pegawaiData';
import { opdData } from './data/opd';
import { lokasiData } from './data/data_lokasi';
import { unorData } from './data/data_unor';
import { instansiData } from './data/data_instansi';
import { loadSession, touchSession, clearAllSessions } from './lib/sessionManager';

const PAGES = [
  { id: 'tabLogin', icon: Home, label: 'Beranda', component: LoginServer, path: '/beranda' },
  { id: 'tabAbsen', icon: Fingerprint, label: 'Submit Presensi', component: Presensi, path: '/submit-presensi' },
  { id: 'tabLog', icon: FileText, label: 'History Presensi', component: LogPresensi, path: '/history-presensi' },
  { id: 'tabInputAktivitas', icon: Edit3, label: 'Produktivitas Harian', component: Produktivitas, path: '/produktivitas-harian' },
  { id: 'tabAktivitas', icon: Activity, label: 'History Produktivitas', component: LogProduktivitas, path: '/history-produktivitas' },
  { id: 'tabReview', icon: BarChart3, label: 'Review Produktivitas', component: ReviewProduktivitas, path: '/review-produktivitas' },
  { id: 'tabIzin', icon: FileCheck, label: 'Izin/Cuti', component: Izin, path: '/izin-cuti' },
  { id: 'tabLogPresensiInstansi', icon: Building2, label: 'History Presensi Instansi', component: LogPresensiInstansi, path: '/history-presensi-instansi' },
  { id: 'tabDatabase', icon: DatabaseIcon, label: 'Database Pegawai', component: Database, path: '/database-pegawai' },
  { id: 'tabUnor', icon: Network, label: 'Struktur Instansi', component: Unor, path: '/struktur-instansi' },
  { id: 'tabLokasi', icon: MapPin, label: 'Lokasi Instansi', component: Lokasi, path: '/lokasi-instansi' },
  { id: 'tabReport', icon: FileText, label: 'Laporan', component: Laporan, path: '/laporan' },
  { id: 'tabAutomasi', icon: Bot, label: 'Automasi', component: Automasi, path: '/automasi' },
  ...ADMIN_TABS.map(id => ({ id, ...ADMIN_PAGES[id], component: lazyPage(id) })),
];

const PAGE_TONES: Record<string, string> = {
  tabLogin: 'home',
  tabAbsen: 'cart',
  tabLog: 'file',
  tabInputAktivitas: 'tag',
  tabAktivitas: 'chart',
  tabReview: 'ref',
  tabIzin: 'wallet',
  tabLogPresensiInstansi: 'folder',
  tabDatabase: 'gear',
  tabUnor: 'swap',
  tabLokasi: 'folder',
  tabReport: 'user',
  tabAutomasi: 'gear',
};

const SIDEBAR_MENU: SidebarEntry[] = [
  'tabLogin',
  { key: 'presensi', label: 'Presensi', icon: Camera, tone: 'cart', children: ['tabAbsen', 'tabLog'] },
  { key: 'produktivitas', label: 'Produktivitas', icon: Activity, tone: 'tag', children: ['tabInputAktivitas', 'tabAktivitas', 'tabReview'] },
  { key: 'fitur-admin', label: 'Fitur Admin', icon: AdminPeacockIcon, tone: 'wallet', searchable: true, children: ADMIN_MENU },
  'tabIzin',
  'tabLogPresensiInstansi',
  'tabDatabase',
  { key: 'struktur-lokasi', label: 'Instansi dan Laporan', icon: Building2, tone: 'folder', children: ['tabUnor', 'tabLokasi', 'tabReport'] },
  'tabAutomasi',
];

function Clock() {
  const [time, setTime] = useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const tanggal = time.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  });
  const jam = time.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour12: false,
  });

  return (
    <div className="hidden xl:inline-flex h-10 items-center gap-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] px-3.5 text-xs whitespace-nowrap text-[var(--app-muted-fg)] shadow-sm transition-colors">
      <span className="font-medium">{tanggal}</span>
      <span aria-hidden="true" className="h-4 w-px bg-[var(--app-border)]" />
      <span className="text-[0.9375rem] font-bold tabular-nums text-[var(--app-fg)]">{jam}</span>
      <span className="-ml-1 text-[10px] font-bold uppercase">WIB</span>
    </div>
  );
}

function SkeletonBlock({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`bg-slate-200/70 dark:bg-slate-700/40 rounded-xl ${className}`} style={style} />;
}

function BerandaSkeleton() {
  return (
    <div className="w-full space-y-5 sm:space-y-6 animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2 mb-3">
              <SkeletonBlock className="h-3 w-16 sm:w-20 rounded-md" />
              <SkeletonBlock className="h-8 w-8 rounded-lg shrink-0" />
            </div>
            <SkeletonBlock className="h-7 w-20 sm:w-24 mb-2" />
            <SkeletonBlock className="h-3 w-24 sm:w-28 rounded-md" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-5">
            <SkeletonBlock className="h-5 w-36" />
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-3 sm:gap-4">
              <SkeletonBlock className="w-16 h-16 sm:w-20 sm:h-20 rounded-full shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-5 w-40 max-w-full" />
                <SkeletonBlock className="h-4 w-28 max-w-full rounded-md" />
              </div>
            </div>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-slate-50 dark:bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-start gap-2.5">
                <SkeletonBlock className="w-8 h-8 rounded-lg shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <SkeletonBlock className="h-2.5 w-20 rounded-md" />
                  <SkeletonBlock className="h-3.5 w-3/4 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-5">
            <SkeletonBlock className="h-5 w-24" />
          </div>
          <div className="space-y-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50">
                <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <SkeletonBlock className="h-4 w-32 rounded-md" />
                  <SkeletonBlock className="h-3 w-40 max-w-full rounded-md" />
                </div>
                <SkeletonBlock className="w-4 h-4 rounded-md shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

function AutomasiSkeleton() {
  return (
    <div className="w-full space-y-4 sm:space-y-6 pb-8 animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-3 sm:p-4 space-y-3">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <SkeletonBlock className="w-2.5 h-2.5 rounded-full shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonBlock className="h-3 w-24 rounded-md" />
              <SkeletonBlock className="h-2.5 w-36 max-w-full rounded-md" />
            </div>
            <SkeletonBlock className="h-7 w-12 rounded-full shrink-0" />
          </div>
          <SkeletonBlock className="h-10 w-10 sm:h-11 sm:w-[106px] rounded-xl shrink-0" />
          <SkeletonBlock className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl shrink-0" />
        </div>

        <div className="flex gap-2 p-1.5 bg-slate-100 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          {[72, 78, 90, 56].map((w, i) => (
            <SkeletonBlock key={i} className="h-[42px] rounded-xl shrink-0" style={{ width: w }} />
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="space-y-2">
            <SkeletonBlock className="h-6 w-40" />
            <SkeletonBlock className="h-4 w-72 max-w-full rounded-md" />
          </div>
          <div className="flex flex-wrap gap-2">
            <SkeletonBlock className="h-10 w-28 sm:w-32 rounded-xl" />
            <SkeletonBlock className="h-10 w-28 sm:w-32 rounded-xl" />
          </div>
        </div>
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 bg-slate-50/40 dark:bg-slate-900/20">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <SkeletonBlock className="h-4 w-36 sm:w-40 rounded-md" />
                    <SkeletonBlock className="h-5 w-14 rounded-full" />
                  </div>
                  <SkeletonBlock className="h-3 w-full max-w-[18rem] rounded-md" />
                  <SkeletonBlock className="h-3 w-4/5 max-w-[13rem] rounded-md" />
                </div>
                <div className="flex gap-2 shrink-0">
                  <SkeletonBlock className="h-10 w-20 sm:w-24 rounded-xl" />
                  <SkeletonBlock className="h-10 w-16 sm:w-20 rounded-xl" />
                  <SkeletonBlock className="h-10 w-10 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Log Presensi / Log Produktivitas / Review / History Instansi: card + title border-b + search + date + table */
function HistoryPageSkeleton(_props: { accent?: 'orange' | 'blue' | 'emerald' | 'violet' }) {
  const accentBar = 'bg-blue-500';
  const accentBorder = 'border-blue-500/50';
  return (
    <div className="w-full mx-auto animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className={`border-b-2 ${accentBorder} pb-3 mb-2 flex items-center gap-2`}>
          <SkeletonBlock className={`h-5 w-5 rounded-md ${accentBar} opacity-40`} />
          <SkeletonBlock className="h-6 w-52 sm:w-64 rounded-md" />
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <SkeletonBlock className="h-2.5 w-28 rounded-md" />
              <SkeletonBlock className="h-4 w-40 rounded-md" />
              <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
            </div>
            <SkeletonBlock className="h-10 w-full md:w-80 rounded-xl shrink-0" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
        </div>

        <SkeletonBlock className="h-11 w-full rounded-xl" />

        <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/80">
          <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <SkeletonBlock className="h-3.5 col-span-3 rounded-md" />
            <SkeletonBlock className="h-3.5 col-span-3 rounded-md" />
            <SkeletonBlock className="h-3.5 col-span-4 rounded-md" />
            <SkeletonBlock className="h-3.5 col-span-2 rounded-md" />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="grid grid-cols-12 gap-4 px-4 py-4 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0 items-center">
              <div className="col-span-3 space-y-1.5">
                <SkeletonBlock className="h-6 w-24 rounded-md" />
                <SkeletonBlock className="h-3 w-28 rounded-md" />
              </div>
              <SkeletonBlock className="h-4 col-span-3 rounded-md" />
              <SkeletonBlock className="h-4 col-span-4 rounded-md" />
              <SkeletonBlock className="h-16 col-span-2 rounded-xl" />
            </div>
          ))}
        </div>

        <div className="md:hidden space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <SkeletonBlock className="h-5 w-24 rounded-md" />
                  <SkeletonBlock className="h-3 w-32 rounded-md" />
                </div>
                <SkeletonBlock className="h-14 w-14 rounded-xl shrink-0" />
              </div>
              <SkeletonBlock className="h-3 w-full rounded-md" />
              <SkeletonBlock className="h-3 w-4/5 rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Submit Presensi */
function PresensiSkeleton() {
  return (
    <div className="w-full mx-auto animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
        <div className="border-b-2 border-blue-500/50 pb-3 flex items-center gap-2">
          <SkeletonBlock className="h-5 w-5 rounded-md bg-blue-500 opacity-40" />
          <SkeletonBlock className="h-6 w-40 sm:w-52 rounded-md" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <SkeletonBlock className="h-2.5 w-28 rounded-md" />
                  <SkeletonBlock className="h-4 w-40 rounded-md" />
                  <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
                </div>
                <SkeletonBlock className="h-10 w-full md:w-72 rounded-xl" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3.5 w-20 rounded-md" />
                <SkeletonBlock className="h-11 w-full rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3.5 w-20 rounded-md" />
                <SkeletonBlock className="h-11 w-full rounded-xl" />
              </div>
            </div>

            <div className="space-y-2">
              <SkeletonBlock className="h-3.5 w-28 rounded-md" />
              <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20 p-6 sm:p-8 flex flex-col items-center gap-3">
                <SkeletonBlock className="h-12 w-12 rounded-2xl" />
                <SkeletonBlock className="h-4 w-48 max-w-full rounded-md" />
                <SkeletonBlock className="h-3 w-36 max-w-full rounded-md" />
                <div className="flex gap-2 mt-1">
                  <SkeletonBlock className="h-10 w-28 rounded-xl" />
                  <SkeletonBlock className="h-10 w-28 rounded-xl" />
                </div>
              </div>
            </div>

            <SkeletonBlock className="h-12 w-full rounded-xl" />
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-900/20">
              <SkeletonBlock className="h-4 w-28 rounded-md" />
              <SkeletonBlock className="h-10 w-full rounded-xl" />
              <SkeletonBlock className="h-10 w-full rounded-xl" />
              <SkeletonBlock className="h-10 w-full rounded-xl" />
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
              <SkeletonBlock className="h-4 w-32 rounded-md" />
              <SkeletonBlock className="h-3 w-full rounded-md" />
              <SkeletonBlock className="h-3 w-5/6 rounded-md" />
              <SkeletonBlock className="h-3 w-2/3 rounded-md" />
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Produktivitas Harian / form input */
function ProduktivitasSkeleton() {
  return (
    <div className="w-full mx-auto animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
        <div className="border-b-2 border-blue-500/50 pb-3 flex items-center gap-2">
          <SkeletonBlock className="h-5 w-5 rounded-md bg-blue-500 opacity-40" />
          <SkeletonBlock className="h-6 w-48 sm:w-60 rounded-md" />
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <SkeletonBlock className="h-2.5 w-28 rounded-md" />
              <SkeletonBlock className="h-4 w-40 rounded-md" />
              <SkeletonBlock className="h-3 w-52 max-w-full rounded-md" />
            </div>
            <SkeletonBlock className="h-10 w-full md:w-72 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
        </div>

        <div className="space-y-1.5">
          <SkeletonBlock className="h-3.5 w-28 rounded-md" />
          <SkeletonBlock className="h-24 w-full rounded-xl" />
        </div>

        <div className="space-y-2">
          <SkeletonBlock className="h-3.5 w-24 rounded-md" />
          <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20 p-6 flex flex-col items-center gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-xl" />
            <SkeletonBlock className="h-3.5 w-40 rounded-md" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <SkeletonBlock className="h-11 w-full sm:w-40 rounded-xl" />
          <SkeletonBlock className="h-11 w-full sm:w-36 rounded-xl" />
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Database Pegawai */
function DatabaseSkeleton() {
  return (
    <div className="w-full animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-5 w-5 rounded-md" />
            <SkeletonBlock className="h-6 w-44 rounded-md" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SkeletonBlock className="h-12 w-full rounded-xl md:col-span-2" />
          <SkeletonBlock className="h-12 w-full rounded-xl" />
        </div>

        <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm bg-white dark:bg-slate-900">
          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[680px] sm:min-w-full">
              <div className="grid grid-cols-[170px_minmax(220px,1.2fr)_minmax(260px,1fr)] sm:grid-cols-[190px_minmax(240px,1.2fr)_minmax(280px,1fr)] px-3 py-2.5 sm:px-4 sm:py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 gap-3">
                <SkeletonBlock className="h-3.5 w-10 rounded-md" />
                <SkeletonBlock className="h-3.5 w-28 rounded-md" />
                <SkeletonBlock className="h-3.5 w-20 rounded-md" />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className="grid grid-cols-[170px_minmax(220px,1.2fr)_minmax(260px,1fr)] sm:grid-cols-[190px_minmax(240px,1.2fr)_minmax(280px,1fr)] px-3 py-3 sm:px-4 gap-3 items-start">
                    <SkeletonBlock className="h-4 w-28 rounded-md" />
                    <div className="space-y-1.5 pr-2">
                      <SkeletonBlock className="h-4 w-full rounded-md" />
                      <SkeletonBlock className="h-4 w-2/3 rounded-md" />
                    </div>
                    <div className="space-y-1.5">
                      <SkeletonBlock className="h-4 w-full rounded-md" />
                      <SkeletonBlock className="h-4 w-3/4 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex justify-end px-2">
          <SkeletonBlock className="h-4 w-32 rounded-md" />
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Izin/Cuti */
function IzinSkeleton() {
  return (
    <div className="w-full mx-auto animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="border-b-2 border-blue-500/50 pb-3 mb-2 flex items-center gap-2">
          <SkeletonBlock className="h-5 w-5 rounded-md bg-blue-500 opacity-40" />
          <SkeletonBlock className="h-6 w-32 sm:w-40 rounded-md" />
        </div>

        <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-xl">
          <SkeletonBlock className="h-10 flex-1 rounded-lg" />
          <SkeletonBlock className="h-10 flex-1 rounded-lg" />
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <SkeletonBlock className="h-2.5 w-28 rounded-md" />
              <SkeletonBlock className="h-4 w-40 rounded-md" />
              <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
            </div>
            <SkeletonBlock className="h-10 w-full md:w-80 rounded-xl shrink-0" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24 rounded-md" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
        </div>

        <SkeletonBlock className="h-11 w-full rounded-xl" />

        <div className="space-y-3 pt-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-start gap-3 sm:justify-between">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <SkeletonBlock className="h-5 w-28 rounded-md" />
                  <SkeletonBlock className="h-5 w-16 rounded-full" />
                </div>
                <SkeletonBlock className="h-3 w-64 max-w-full rounded-md" />
                <SkeletonBlock className="h-3 w-44 max-w-full rounded-md" />
              </div>
              <SkeletonBlock className="h-16 w-16 rounded-xl shrink-0 self-start" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Laporan */
function LaporanSkeleton() {
  return (
    <div className="w-full animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
        <div className="border-b-2 border-blue-500/50 pb-3 flex items-center gap-2">
          <SkeletonBlock className="h-5 w-5 rounded-md bg-blue-500 opacity-40" />
          <SkeletonBlock className="h-6 w-36 rounded-md" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-24 rounded-md" />
              <SkeletonBlock className="h-11 w-full rounded-xl" />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <SkeletonBlock className="h-11 w-36 rounded-xl" />
          <SkeletonBlock className="h-11 w-32 rounded-xl" />
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="h-12 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-4 py-4 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0 flex gap-4">
              <SkeletonBlock className="h-4 w-1/4 rounded-md" />
              <SkeletonBlock className="h-4 w-1/3 rounded-md" />
              <SkeletonBlock className="h-4 w-1/5 rounded-md" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Struktur Instansi / Unor */
function UnorSkeleton() {
  return (
    <div className="w-full animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="bg-white dark:bg-slate-800 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-xl">
          <SkeletonBlock className="h-10 flex-1 rounded-lg" />
          <SkeletonBlock className="h-10 flex-1 rounded-lg" />
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <SkeletonBlock className="h-11 w-full sm:flex-1 rounded-xl" />
          <SkeletonBlock className="h-11 w-full sm:w-44 rounded-xl" />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20 min-h-[320px] sm:min-h-[420px] p-4 sm:p-6 flex items-start justify-center">
          <div className="w-full max-w-3xl space-y-6">
            <div className="flex justify-center"><SkeletonBlock className="h-20 w-56 rounded-2xl" /></div>
            <div className="flex justify-center"><SkeletonBlock className="h-6 w-px rounded-full" /></div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {[0,1,2,3,4,5].map((i) => (
                <SkeletonBlock key={i} className="h-16 rounded-2xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

function GenericSkeleton() {
  return (
    <div className="w-full space-y-5 sm:space-y-6 animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="space-y-2">
        <SkeletonBlock className="h-7 sm:h-8 w-44 sm:w-56" />
        <SkeletonBlock className="h-4 w-64 sm:w-80 max-w-full rounded-md" />
      </div>
      <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
          <SkeletonBlock className="h-11 w-full sm:w-64 rounded-xl" />
          <div className="flex gap-2">
            <SkeletonBlock className="h-11 w-full sm:w-32 rounded-xl" />
            <SkeletonBlock className="h-11 w-11 rounded-xl shrink-0" />
          </div>
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0 space-y-2">
                  <SkeletonBlock className="h-4 w-40 sm:w-52 max-w-full rounded-md" />
                  <SkeletonBlock className="h-3 w-56 sm:w-72 max-w-full rounded-md" />
                </div>
                <SkeletonBlock className="h-9 w-16 sm:w-20 rounded-xl shrink-0" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

/** Fitur Admin: jalur halaman, bilah judul biru, penyaring, lalu tabel. */
function AdminPageSkeleton() {
  return (
    <div className="w-full animate-pulse space-y-4" aria-label="Memuat halaman" role="status">
      <SkeletonBlock className="h-4 w-56 rounded-md" />
      <div className="overflow-hidden rounded-sm bg-white shadow-sm dark:bg-slate-800">
        <div className="h-[49px] bg-primary-500/70" />
        <div className="space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map(i => <SkeletonBlock key={i} className="h-11 rounded-lg" />)}</div>
          <div className="space-y-px border border-slate-200 dark:border-slate-700">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="px-4 py-3.5"><SkeletonBlock className="h-4 rounded-md" /></div>)}</div>
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

function PageLoading({ pageId }: { pageId?: string }) {
  if (pageId === 'tabLogin') return <BerandaSkeleton />;
  if (pageId === 'tabAutomasi') return <AutomasiSkeleton />;
  if (pageId === 'tabAbsen') return <PresensiSkeleton />;
  if (pageId === 'tabInputAktivitas') return <ProduktivitasSkeleton />;
  if (pageId === 'tabDatabase') return <DatabaseSkeleton />;
  if (pageId === 'tabIzin') return <IzinSkeleton />;
  if (pageId === 'tabReport') return <LaporanSkeleton />;
  if (pageId === 'tabUnor') return <UnorSkeleton />;
  if (pageId === 'tabLog') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabAktivitas') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabLogPresensiInstansi') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabReview') return <HistoryPageSkeleton accent="blue" />;
  if (pageId && pageId in ADMIN_PAGES) return <AdminPageSkeleton />;
  return <GenericSkeleton />;
}

class PageErrorBoundary extends React.Component<React.PropsWithChildren<{ pageId: string }>, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  retry = () => {
    pageModuleCache.delete(this.props.pageId);
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-center justify-center p-8 rounded-3xl border border-rose-200/50 bg-rose-50/50 dark:border-rose-900/30 dark:bg-rose-950/20 backdrop-blur-sm text-center">
        <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400 rounded-full flex items-center justify-center mb-4">
          <X className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-semibold text-rose-900 dark:text-rose-200">Gagal Memuat Halaman</h3>
        <p className="mt-2 text-sm text-rose-600/80 dark:text-rose-300/80 max-w-md">
          Terjadi kesalahan saat mencoba memuat komponen ini. Sesi Anda tetap aman. Silakan coba muat ulang.
        </p>
        {this.state.error && (
          <pre className="mt-3 max-w-full overflow-auto rounded-lg bg-rose-100/70 dark:bg-rose-950/40 p-3 text-left text-[11px] text-rose-800 dark:text-rose-200 whitespace-pre-wrap break-words">
            {String(this.state.error?.message || this.state.error)}
          </pre>
        )}
        <button 
          type="button" 
          onClick={this.retry} 
          className="mt-6 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950 transition-all active:scale-95"
        >
          Coba Lagi
        </button>
      </div>
    );
  }
}

function MainApp({ onLogout, isDarkMode, toggleDarkMode }: { onLogout: () => void, isDarkMode: boolean, toggleDarkMode: () => void }) {
  const { pegawai, setPegawai, setConfig, setLoginForm, activePage, setActivePage, tabPermissions, setTabPermissions, currentUser, userRole, setCurrentUser, autoLoginTrigger, developerMode, setDeveloperMode } = useAppContext();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Aktifkan pull-to-refresh native browser di mobile saat sudah login.
  React.useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overscrollBehaviorY;
    const prevBody = body.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = 'auto';
    body.style.overscrollBehaviorY = 'auto';
    return () => {
      html.style.overscrollBehaviorY = prevHtml;
      body.style.overscrollBehaviorY = prevBody;
    };
  }, []);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem('jadhuman.sidebar.expanded');
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch {}
    return true;
  });

  React.useEffect(() => {
    try { localStorage.setItem('jadhuman.sidebar.expanded', isSidebarExpanded ? '1' : '0'); } catch {}
  }, [isSidebarExpanded]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'none'|'username'|'password'>('none');
  const [isUserMgmtOpen, setIsUserMgmtOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Filter pages berdasarkan permissions
  const visiblePages = React.useMemo(() => PAGES.filter(page => {
    if (userRole === 'admin') return true;
    if (page.id === 'tabLogin') return true; // Beranda selalu aktif
    const permissionKey = page.id === 'tabLokasi' ? 'tabUnor' : page.id;
    return (tabPermissions as any)[permissionKey] === true;
  }), [userRole, tabPermissions]);

  React.useEffect(() => {
    if (visiblePages.length === 0) return;
    const allowed = visiblePages.some(p => p.id === activePage);
    if (!allowed) setActivePage(visiblePages[0].id);
  }, [activePage, visiblePages, setActivePage]);

  React.useEffect(() => {
    if (!pegawai && !currentUser && activePage !== 'tabLogin') {
      setActivePage('tabLogin');
    }
  }, [pegawai, currentUser, activePage, setActivePage]);

  const handleLogout = () => {
    onLogout();
    // Bersihkan state context setelah animasi keluar selesai agar sidebar tetap stabil
    setTimeout(() => setCurrentUser(null), 450);
  };

  const handleServerSessionLogout = () => {
    if (currentUser?.username) clearServerLoginCache(currentUser.username);
    setPegawai(null);
    setConfig(prev => ({
      ...prev,
      idPegawai: '',
      deviceId: '',
      latitude: '',
      longitude: '',
      idLokasi: '',
      kodeInstansi: '',
      kodeUnor: '',
    }));
    setLoginForm({ username: '', password: '' });
    setActivePage('tabLogin');
    setIsMobileMenuOpen(false);
  };

  const lastHandledAutoLogin = React.useRef(0);
  React.useEffect(() => {
    if (autoLoginTrigger === 0) return;
    if (lastHandledAutoLogin.current === autoLoginTrigger) return;
    lastHandledAutoLogin.current = autoLoginTrigger;

    const runAutoLogin = async () => {
      if (pegawai) return;
      if (!currentUser || !currentUser.username) return;

      try {
        const jadhumanUsername = currentUser.username;
        const cached = getServerLoginCache(jadhumanUsername);
        
        if (cached && cached.serverUsername && cached.serverPassword) {
          setLoginForm({ username: cached.serverUsername, password: cached.serverPassword });
          setPegawai(cached.pegawai);
          setConfig(prev => ({
            ...prev,
            idPegawai:    cached.config.idPegawai    || prev.idPegawai,
            deviceId:     cached.config.deviceId     || prev.deviceId,
            latitude:     cached.config.latitude     || prev.latitude,
            longitude:    cached.config.longitude    || prev.longitude,
            idLokasi:     cached.config.idLokasi     || prev.idLokasi,
            kodeInstansi: cached.config.kodeInstansi || prev.kodeInstansi,
            kodeUnor:     cached.config.kodeUnor     || prev.kodeUnor,
          }));
          return;
        }

        const docSnap = await getDoc(doc(db, 'jadhuman_server_logins', currentUser.id));
        if (!docSnap.exists()) return;

        const storedRaw = docSnap.data();
        let stored: Record<string, any> = storedRaw;
        
        if (storedRaw.encrypted && typeof storedRaw.encrypted === 'string') {
          const encStr: string = storedRaw.encrypted;
          if (encStr.startsWith('ENC$') && encStr.endsWith('$SEC')) {
            const decoded = decryptPayload(encStr);
            if (decoded && Object.keys(decoded).length > 0) {
              stored = decoded;
            }
          }
        }

        if (!stored.username || !stored.password) return;
        setLoginForm({ username: stored.username, password: stored.password });

        const payload = {
          username: stored.username,
          password: stored.password,
          versi: stored.versi || '2.0.0',
        };
        
        const data = await sendRequest('/login/do_LoginMobile', payload);
        if (data?.success) {
          setPegawai({ ...data, password: stored.password });
          setConfig(prev => ({
            ...prev,
            idPegawai:    data.id || data.id_pegawai || stored.idPegawai || prev.idPegawai,
            deviceId:     data.emai || data.imei || data.device_id || stored.deviceId || prev.deviceId,
            latitude:     data.lat || data.latitude || stored.latitude || prev.latitude,
            longitude:    data.long || data.longitude || data.longtitude || stored.longitude || prev.longitude,
            idLokasi:     data.id_lokasi || stored.idLokasi || prev.idLokasi,
            kodeInstansi: data.kode_instansi || stored.kodeInstansi || prev.kodeInstansi,
            kodeUnor:     data.kode_unor || stored.kodeUnor || prev.kodeUnor,
          }));
        }
      } catch (err) {
        console.error('Background auto-login error:', err);
      }
    };
    runAutoLogin();
  }, [autoLoginTrigger]);

  React.useEffect(() => {
    if (autoLoginTrigger > 0) return;
    if (!currentUser?.username) return;
    if (pegawai) return;

    const jadhumanUsername = currentUser.username;
    const cached = getServerLoginCache(jadhumanUsername);
    if (cached && cached.serverUsername && cached.serverPassword) {
      setLoginForm({ username: cached.serverUsername, password: cached.serverPassword });
      setPegawai(cached.pegawai);
      setConfig(prev => ({
        ...prev,
        idPegawai:    cached.config.idPegawai    || prev.idPegawai,
        deviceId:     cached.config.deviceId     || prev.deviceId,
        latitude:     cached.config.latitude     || prev.latitude,
        longitude:    cached.config.longitude    || prev.longitude,
        idLokasi:     cached.config.idLokasi     || prev.idLokasi,
        kodeInstansi: cached.config.kodeInstansi || prev.kodeInstansi,
        kodeUnor:     cached.config.kodeUnor     || prev.kodeUnor,
      }));
    }
  }, [currentUser]);

  // Siapkan data pencarian dan kode semua menu di latar belakang, satu per satu, agar siap saat dibuka.
  React.useEffect(() => {
    let active = true;
    const prepare = async () => {
      const canSearch = userRole === 'admin' || Object.entries(tabPermissions).some(([key, allowed]) => allowed && key.startsWith('allowSearch'));
      const tasks: Array<() => Promise<unknown>> = [
        opdData.load,
        ...(canSearch ? [pegawaiSearchData.load] : []),
        ...visiblePages.filter(page => page.id in pageImporters).map(page => () => loadPageModule(page.id)),
        lokasiData.load,
        ...(visiblePages.some(page => page.id === 'tabUnor') ? [unorData.load, instansiData.load] : []),
      ];
      for (const task of tasks) {
        if (!active) return;
        await task().catch(() => undefined);
      }
    };
    const timer = window.setTimeout(() => void prepare(), 1500);
    return () => { active = false; window.clearTimeout(timer); };
  }, [userRole, tabPermissions, visiblePages]);

  // Sesi lokal harus cocok dengan Firebase Auth; hak akses mengikuti data terbaru dari server.
  React.useEffect(() => watchProfile(profile => {
    if (!profile || profile.id !== currentUser?.id || profile.role !== currentUser.role) {
      onLogout();
      return;
    }
    setTabPermissions(profile.permissions);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [currentUser?.id, currentUser?.role, onLogout]);

  // Tombol Back perangkat menutup overlay lebih dulu (ditangani listener popstate di AppContext).
  useBackButton(() => { setIsMobileMenuOpen(false); return true; }, isMobileMenuOpen);
  useBackButton(() => { setIsSettingsOpen(false); return true; }, isSettingsOpen);
  useBackButton(() => { setIsUserMgmtOpen(false); return true; }, isUserMgmtOpen);
  useBackButton(() => { setIsLogoutConfirmOpen(false); return true; }, isLogoutConfirmOpen);

  React.useEffect(() => {
    const closeInspector = () => setDeveloperMode(false);
    window.addEventListener('close-developer-inspector', closeInspector);
    return () => window.removeEventListener('close-developer-inspector', closeInspector);
  }, [setDeveloperMode]);

  React.useEffect(() => {
    if (developerMode && window.innerWidth >= 1024) setIsSidebarExpanded(false);
  }, [developerMode]);

  React.useEffect(() => {
    const onCollapse = () => {
      if (window.innerWidth >= 1024) setIsSidebarExpanded(false);
    };
    window.addEventListener('jadhuman:collapse-sidebar', onCollapse);
    return () => window.removeEventListener('jadhuman:collapse-sidebar', onCollapse);
  }, []);

  React.useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setIsMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [isMobileMenuOpen]);

  const activePageData = (() => {
    const found = PAGES.find(page => page.id === activePage);
    if (!found) return visiblePages[0] || PAGES[0];
    const isAllowed = userRole === 'admin' || visiblePages.some(page => page.id === activePage);
    if (!isAllowed) {
      const fallback = visiblePages[0] || PAGES[0];
      if (typeof window !== 'undefined' && window.location.pathname !== fallback.path) {
        window.history.replaceState(null, '', fallback.path);
      }
      return fallback;
    }
    return found;
  })();
  
  const ActiveComponent = activePageData.component;
  const isExpanded = isSidebarExpanded || isMobileMenuOpen;
  const openPage = (pageId: string) => { setActivePage(pageId); setIsMobileMenuOpen(false); };
  const preloadPage = (pageId: string) => { if (pageId in pageImporters) void loadPageModule(pageId).catch(() => undefined); };

  return (
    <div className="bg-[var(--shell-frame)] text-[var(--app-fg)] font-sans h-[100dvh] w-full flex transition-colors duration-300 overflow-hidden relative lg:p-3 lg:pl-0">
      
      {/* Sidebar — gaya warna & model mengikuti SIPD Kemendagri */}
      <aside
        aria-label="Navigasi utama"
        className={`sb ${!isExpanded ? 'is-collapsed' : ''} ${isMobileMenuOpen ? 'is-mobile-open' : ''} flex flex-col h-full z-40`}
      >
        {/* Floating toggle buka/tutup sidebar */}
        <button
          type="button"
          className="sb-float-toggle"
          onClick={() => setIsSidebarExpanded(prev => !prev)}
          aria-label={isSidebarExpanded ? 'Kecilkan sidebar' : 'Lebarkan sidebar'}
          aria-expanded={isSidebarExpanded}
        >
          {isSidebarExpanded ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        </button>

        {/* Sidebar Header */}
        <div className="sb-top">
          <button
            type="button"
            className="sb-brand"
            onClick={() => {
              if (visiblePages.some(page => page.id === 'tabLogin')) {
                setActivePage('tabLogin');
                setIsMobileMenuOpen(false);
              }
            }}
            aria-label="JADHUMAN, ke Beranda"
          >
            <span className="flex items-center flex-none">
              <AppLogo className="sb-logo-img" />
            </span>
            <span className="sb-brand-text">JADHUMAN</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="sb-mobile-close"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="sb-nav" aria-label="Menu">
          <div className="sb-scroll">
            <SidebarMenu
              menu={SIDEBAR_MENU}
              pages={visiblePages}
              tones={PAGE_TONES}
              activePage={activePage}
              expanded={isExpanded}
              onOpen={openPage}
              onPreload={preloadPage}
              onExpand={() => setIsSidebarExpanded(true)}
            />
          </div>
        </nav>

        {/* Logout Footer */}
        <div className="sb-footer">
          <button
            type="button"
            onClick={() => setIsLogoutConfirmOpen(true)}
            className="sb-link sb-logout"
            aria-label="Keluar Aplikasi"
            data-tip={!isExpanded ? 'Keluar Aplikasi' : undefined}
          >
            <span className="sb-chip"><LogOut aria-hidden="true" /></span>
            <span className="sb-label">Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] z-50 lg:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Main Content Area — canvas SIPD */}
      <div className={`flex-1 flex flex-col min-w-0 h-[100dvh] lg:h-auto relative overflow-hidden bg-[var(--app-canvas)] lg:rounded-[22px] lg:border lg:border-white/10 lg:shadow-[0_18px_44px_-20px_rgba(3,55,102,0.28)] transition-all duration-300 ${isMobileMenuOpen ? 'blur-sm pointer-events-none lg:blur-none lg:pointer-events-auto' : ''}`}>
        
        {/* Header */}
        <PullToRefresh className="shrink-0 z-20" scrollSelector="[data-ptr-scroll]">
        <header className="app-mobile-header flex items-center justify-between gap-2 border-b border-[var(--app-border)]/70 bg-[var(--app-canvas)] px-3 py-2.5 transition-colors duration-300 sm:gap-3 sm:px-4 lg:py-3 lg:pl-6 lg:pr-5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] active:scale-95 lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (visiblePages.some(page => page.id === 'tabLogin')) setActivePage('tabLogin');
                }}
                aria-label="Beranda"
                className="hidden sm:grid size-8 shrink-0 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
              >
                <Home className="w-4 h-4" />
              </button>
              <ChevronRight className="hidden sm:block w-3.5 h-3.5 shrink-0 text-[var(--app-muted-fg)]/50" aria-hidden="true" />
              <h2 className="truncate text-base sm:text-lg font-bold tracking-[-0.015em] text-[var(--app-fg)]">{activePageData.label}</h2>
            </nav>
          </div>
          
          <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5">
            <Clock />
            
            {/* Akun Dropdown */}
            <AkunDropdown
              displayName={(pegawai?.nama || currentUser?.username || 'Akun').split(' ')[0]}
              subtitle={pegawai?.nip || currentUser?.username || ''}
              roleLabel={userRole === 'admin' ? 'Admin' : 'User'}
              photoUrl={pegawai?.foto ? `/api/proxy-image?path=${encodeURIComponent(pegawai.foto)}` : null}
              items={[
                {
                  id: 'pengaturan-akun',
                  label: 'Pengaturan Akun',
                  hint: 'Gaya tanggal, username, dan password',
                  icon: <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                  onClick: () => { setSettingsSection('none'); setIsSettingsOpen(true); },
                },
                ...(pegawai ? [{
                  id: 'ubah-password-server',
                  label: 'Ubah Password',
                  hint: 'Ubah password server presensi',
                  icon: <KeyRound className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                  onClick: () => { setActivePage('tabLogin'); window.setTimeout(() => window.dispatchEvent(new CustomEvent('jadhuman:open-server-password')), 60); },
                }, {
                  id: 'ubah-foto-profil',
                  label: 'Ubah Foto Profil',
                  hint: 'Perbarui foto profil server',
                  icon: <Camera className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                  onClick: () => { setActivePage('tabLogin'); window.setTimeout(() => window.dispatchEvent(new CustomEvent('jadhuman:open-profile-photo')), 60); },
                }] : []),
                ...(userRole === 'admin' ? [{
                  id: 'manajemen-pengguna',
                  label: 'Manajemen Pengguna',
                  hint: 'Kelola user dan permission akses',
                  icon: <Shield className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setIsUserMgmtOpen(true),
                }] : []),
                ...(userRole === 'admin' ? [{
                  id: 'dev-inspector',
                  label: 'Developer Inspector',
                  hint: developerMode ? 'Matikan panel inspeksi jaringan' : 'Buka panel inspeksi jaringan',
                  icon: <Code2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setDeveloperMode(!developerMode),
                }] : []),
                {
                  id: 'logout',
                  label: 'Keluar Sesi',
                  hint: 'Akhiri sesi server',
                  icon: <LogOut className="w-4 h-4 text-rose-500" />,
                  tone: 'danger' as const,
                  onClick: handleServerSessionLogout,
                },
              ] as AkunDropdownItem[]}
            />

            {/* Dark Mode Toggle */}
            <button 
              onClick={toggleDarkMode} 
              aria-label={isDarkMode ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-primary)]/40 active:scale-95"
            >
              {isDarkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
            </button>
          </div>
        </header>
        </PullToRefresh>

        {/* Scrollable Page Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto overscroll-y-auto custom-scrollbar relative" style={{ WebkitOverflowScrolling: 'touch' }} data-ptr-scroll="1">
          <main className="app-mobile-main flex-1 min-w-0 overflow-x-hidden px-4 py-5 sm:px-6 lg:py-5 w-full">
            <div className="mx-auto min-w-0 w-full max-w-[1600px]">
              <PageErrorBoundary key={activePageData.id} pageId={activePageData.id}>
                <Suspense fallback={<PageLoading pageId={activePageData.id} />}>
                  <motion.div
                    key={activePageData.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  >
                    <ActiveComponent />
                  </motion.div>
                </Suspense>
              </PageErrorBoundary>
            </div>
          </main>
        </div>
      </div>

      <AnimatePresence>
        {isSettingsOpen && (
          <Suspense fallback={null}>
            <LazySettingAkunModal onClose={() => setIsSettingsOpen(false)} initialSection={settingsSection} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isUserMgmtOpen && (
          <Suspense fallback={null}>
            <LazyUserManagementModal onClose={() => setIsUserMgmtOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={() => { setIsLogoutConfirmOpen(false); handleLogout(); }}
        title="Keluar Aplikasi"
        message="Apakah Anda yakin ingin keluar dari JADHUMAN?"
        confirmLabel="Keluar"
        cancelLabel="Batal"
        tone="danger"
      />

      <DeveloperInspector enabled={developerMode} />
    </div>
  );
}

const LazySettingAkunModal = React.lazy(() => import('./components/SettingAkunModal'));
const LazyUserManagementModal = React.lazy(() => import('./components/UserManagementModal'));

export default function App() {
  const { isDarkMode, toggleDarkMode } = useDarkMode();

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return !!loadSession();
  });

  const redirectPath = React.useMemo(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname === '/login-info' ? '/beranda' : window.location.pathname;
      if (path !== '/' && path !== '/login') {
        return path;
      }
    }
    return null;
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  // Sesi aplikasi sudah kedaluwarsa saat dibuka: jangan tinggalkan sesi Firebase yang masih aktif.
  React.useEffect(() => {
    if (!loadSession()) void signOutUser();
  }, []);

  const handleLogout = React.useCallback(() => {
    clearAllSessions();
    clearAllServerLoginCaches();
    saveWebNewSession(null);
    void signOutUser();
    setIsAuthenticated(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/login');
    }
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isAuthenticated) {
      if (window.location.pathname !== '/login') {
        window.history.replaceState(null, '', '/login');
      }
    } else {
      if (window.location.pathname === '/login' || window.location.pathname === '/') {
        const target = redirectPath || '/beranda';
        window.history.replaceState(null, '', target);
        window.dispatchEvent(new Event('popstate'));
      }
    }
  }, [isAuthenticated, redirectPath]);

  React.useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    const checkSession = () => {
      const session = loadSession();
      if (!session) {
        handleLogout();
      }
    };

    // Dibatasi agar scroll tidak menulis sessionStorage di setiap frame.
    let lastTouch = 0;
    const resetSessionTimer = () => {
      const now = Date.now();
      if (now - lastTouch < 5000) return;
      lastTouch = now;
      touchSession();
    };

    // 'wheel' perlu karena scroll di dalam panel tidak sampai ke window.
    const activityEvents = ['mousedown', 'keydown', 'scroll', 'wheel', 'touchstart', 'click'];
    activityEvents.forEach(event => {
      window.addEventListener(event, resetSessionTimer, { passive: true });
    });

    const interval = setInterval(checkSession, 10000);

    return () => {
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetSessionTimer);
      });
      clearInterval(interval);
    };
  }, [isAuthenticated, handleLogout]);

  return (
    <AppProvider>
      <AnimatePresence
        mode="wait"
        onExitComplete={() => {
          // MainApp masih bisa mengubah URL selama animasi logout; pastikan berakhir di /login.
          if (!isAuthenticated) window.history.replaceState(null, '', '/login');
        }}
      >
        {!isAuthenticated ? (
          <motion.div
            key="login"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            style={{ height: '100dvh', overflow: 'hidden' }}
          >
            <LoginScreen onLogin={handleLogin} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />
          </motion.div>
        ) : (
          <motion.div
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: 'easeInOut' }}
            style={{ height: '100dvh', overflow: 'hidden' }}
          >
            <MainApp onLogout={handleLogout} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />
          </motion.div>
        )}
      </AnimatePresence>
    </AppProvider>
  );
}
