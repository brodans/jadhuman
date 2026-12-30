import React, { Suspense, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { 
  Home, Camera, FileText, Activity, FileCheck, Database as DatabaseIcon, 
  Menu, Moon, Sun, ChevronLeft, ChevronRight, LogOut, X,
  Edit3, BarChart3, Building2, Network, MapPin, Bot, Settings, KeyRound, Code2, Shield, Fingerprint, CalendarCheck,
  ClockAlert, ClipboardX, Gavel, ChartNoAxesColumn, FilePenLine
} from 'lucide-react';
import AdminPeacockIcon from './components/icons/AdminPeacockIcon';
import { useDarkMode } from './hooks/useDarkMode';
import { useBackButton } from './hooks/useBackButton';
import { AppProvider, useAppContext } from './context/AppContext';
import LoginServer from './pages/LoginServer';

type PageModule = { default: React.ComponentType };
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
  tabKendalaPresensi: () => import('./pages/KendalaPresensi'),
  tabKendalaProduktivitas: () => import('./pages/KendalaProduktivitas'),
  tabIzinPenugasanAdmin: () => import('./pages/IzinPenugasanAdmin'),
  tabKehadiranKegiatan: () => import('./pages/KehadiranKegiatan'),
  tabSkorSkp: () => import('./pages/SkorSkp'),
  tabSkorHukumanDisiplin: () => import('./pages/SkorHukumanDisiplin'),
} satisfies Record<string, () => Promise<PageModule>>;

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
const KendalaPresensi = lazyPage('tabKendalaPresensi');
const KendalaProduktivitas = lazyPage('tabKendalaProduktivitas');
const IzinPenugasanAdmin = lazyPage('tabIzinPenugasanAdmin');
const KehadiranKegiatan = lazyPage('tabKehadiranKegiatan');
const SkorSkp = lazyPage('tabSkorSkp');
const SkorHukumanDisiplin = lazyPage('tabSkorHukumanDisiplin');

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
  { id: 'tabIzinPenugasanAdmin', icon: FilePenLine, label: 'Izin Penugasan', component: IzinPenugasanAdmin, path: '/izin-penugasan-admin' },
  { id: 'tabLogPresensiInstansi', icon: Building2, label: 'History Presensi Instansi', component: LogPresensiInstansi, path: '/history-presensi-instansi' },
  { id: 'tabDatabase', icon: DatabaseIcon, label: 'Database Pegawai', component: Database, path: '/database-pegawai' },
  { id: 'tabUnor', icon: Network, label: 'Struktur Instansi', component: Unor, path: '/struktur-instansi' },
  { id: 'tabLokasi', icon: MapPin, label: 'Lokasi Instansi', component: Lokasi, path: '/lokasi-instansi' },
  { id: 'tabReport', icon: FileText, label: 'Laporan', component: Laporan, path: '/laporan' },
  { id: 'tabAutomasi', icon: Bot, label: 'Automasi', component: Automasi, path: '/automasi' },
  { id: 'tabKendalaPresensi', icon: ClockAlert, label: 'Kendala Presensi', component: KendalaPresensi, path: '/kendala-presensi' },
  { id: 'tabKendalaProduktivitas', icon: ClipboardX, label: 'Kendala Produktivitas', component: KendalaProduktivitas, path: '/kendala-produktivitas' },
  { id: 'tabKehadiranKegiatan', icon: CalendarCheck, label: 'Kehadiran Kegiatan', component: KehadiranKegiatan, path: '/kehadiran-kegiatan' },
  { id: 'tabSkorSkp', icon: ChartNoAxesColumn, label: 'Skor SKP', component: SkorSkp, path: '/skor-skp' },
  { id: 'tabSkorHukumanDisiplin', icon: Gavel, label: 'Skor Hukuman Disiplin', component: SkorHukumanDisiplin, path: '/skor-hukuman-disiplin' }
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
  tabKendalaPresensi: 'wallet',
  tabKendalaProduktivitas: 'wallet',
  tabIzinPenugasanAdmin: 'wallet',
  tabKehadiranKegiatan: 'wallet',
  tabSkorSkp: 'chart',
  tabSkorHukumanDisiplin: 'wallet',
};

type PageDef = typeof PAGES[number];
type SidebarMenuItemDef =
  | { kind: 'page'; id: string }
  | { kind: 'group'; key: string; label: string; icon: React.ComponentType<{ className?: string; size?: number | string }>; tone: string; children: string[] };
type ResolvedSidebarItem =
  | { kind: 'page'; page: PageDef }
  | { kind: 'group'; key: string; label: string; icon: React.ComponentType<{ className?: string; size?: number | string }>; tone: string; children: PageDef[] };

const SIDEBAR_MENU: SidebarMenuItemDef[] = [
  { kind: 'page', id: 'tabLogin' },
  { kind: 'group', key: 'presensi', label: 'Presensi', icon: Camera, tone: 'cart', children: ['tabAbsen', 'tabLog'] },
  { kind: 'group', key: 'produktivitas', label: 'Produktivitas', icon: Activity, tone: 'tag', children: ['tabInputAktivitas', 'tabAktivitas', 'tabReview'] },
  { kind: 'group', key: 'fitur-admin', label: 'Fitur Admin', icon: AdminPeacockIcon, tone: 'wallet', children: ['tabIzinPenugasanAdmin', 'tabKehadiranKegiatan', 'tabKendalaPresensi', 'tabKendalaProduktivitas', 'tabSkorSkp', 'tabSkorHukumanDisiplin'] },
  { kind: 'page', id: 'tabIzin' },
  { kind: 'page', id: 'tabLogPresensiInstansi' },
  { kind: 'page', id: 'tabDatabase' },
  { kind: 'group', key: 'struktur-lokasi', label: 'Instansi dan Laporan', icon: Building2, tone: 'folder', children: ['tabUnor', 'tabLokasi', 'tabReport'] },
  { kind: 'page', id: 'tabAutomasi' },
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

function WebNewAdminFormSkeleton() {
  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-6 animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <SkeletonBlock className="h-2.5 w-28 rounded-md" />
            <SkeletonBlock className="h-4 w-44 rounded-md" />
            <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
          </div>
          <SkeletonBlock className="h-10 w-full md:w-72 rounded-xl shrink-0" />
        </div>
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/40 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="flex items-start gap-3 mb-4">
          <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-2 min-w-0 flex-1">
            <SkeletonBlock className="h-4 w-36 rounded-md" />
            <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 items-end">
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-16 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <SkeletonBlock className="h-11 w-full rounded-xl" />
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5"><SkeletonBlock className="h-3.5 w-28 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="space-y-1.5"><SkeletonBlock className="h-3.5 w-28 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5"><SkeletonBlock className="h-3.5 w-24 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="space-y-1.5"><SkeletonBlock className="h-3.5 w-24 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
        </div>
        <SkeletonBlock className="h-11 w-full rounded-xl" />
      </div>

      <div className="mt-2 pt-6 border-t border-slate-100 dark:border-slate-700 space-y-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-4 w-40 rounded-md" />
          <SkeletonBlock className="h-3 w-64 max-w-full rounded-md" />
        </div>
        <div className="grid grid-cols-2 xl:grid-cols-[180px_180px_minmax(0,1fr)] gap-3 items-end">
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-24 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="col-span-2 xl:col-span-1 space-y-1.5">
            <SkeletonBlock className="h-3 w-16 rounded-md" />
            <div className="flex gap-2"><SkeletonBlock className="h-11 w-full rounded-xl" /><SkeletonBlock className="h-11 w-11 rounded-xl shrink-0" /></div>
          </div>
        </div>
        <div className="space-y-2">
          {[0,1,2].map(i => (
            <div key={i} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-2 flex-1 min-w-0">
                <SkeletonBlock className="h-4 w-52 max-w-full rounded-md" />
                <SkeletonBlock className="h-3 w-72 max-w-full rounded-md" />
                <SkeletonBlock className="h-3 w-40 max-w-full rounded-md" />
              </div>
              <div className="flex gap-2 shrink-0"><SkeletonBlock className="h-8 w-16 rounded-lg" /><SkeletonBlock className="h-8 w-16 rounded-lg" /></div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}

function WebNewSkorSkeleton() {
  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 animate-pulse" aria-label="Memuat halaman" role="status">
      <div className="space-y-5">
        <div className="bg-slate-50 dark:bg-slate-900/40 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-start gap-3 mb-4">
            <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-2 min-w-0 flex-1">
              <SkeletonBlock className="h-4 w-36 rounded-md" />
              <SkeletonBlock className="h-3 w-56 max-w-full rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
            <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 items-end">
            <div className="space-y-1.5"><SkeletonBlock className="h-3 w-16 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_auto] gap-3 items-end">
          <div className="col-span-2 md:col-span-2 xl:col-span-1 space-y-1.5"><SkeletonBlock className="h-3 w-16 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <div className="space-y-1.5"><SkeletonBlock className="h-3 w-20 rounded-md" /><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
          <SkeletonBlock className="h-11 w-11 rounded-xl shrink-0" />
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="min-w-[980px]">
            <div className="grid grid-cols-6 gap-3 px-4 py-3 bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700">
              {[0,1,2,3,4,5].map(i => <SkeletonBlock key={i} className="h-3.5 w-20 rounded-md" />)}
            </div>
            {[0,1,2,3,4].map(r => (
              <div key={r} className="grid grid-cols-6 gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                {[0,1,2,3,4,5].map(c => <SkeletonBlock key={c} className="h-4 w-full rounded-md" />)}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2"><SkeletonBlock className="h-4 w-16 rounded-md" /><SkeletonBlock className="h-9 w-16 rounded-lg" /><SkeletonBlock className="h-4 w-20 rounded-md" /></div>
          <div className="flex items-center gap-1.5"><SkeletonBlock className="h-9 w-14 rounded-lg" /><SkeletonBlock className="h-9 w-9 rounded-lg" /><SkeletonBlock className="h-9 w-9 rounded-lg" /><SkeletonBlock className="h-9 w-14 rounded-lg" /></div>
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

function PageLoading({ pageId }: { pageId?: string }) {
  if (pageId === 'tabLogin') return <BerandaSkeleton />;
  if (pageId === 'tabAutomasi') return <AutomasiSkeleton />;
  if (pageId === 'tabAbsen') return <PresensiSkeleton />;
  if (pageId === 'tabInputAktivitas') return <ProduktivitasSkeleton />;
  if (pageId === 'tabDatabase') return <DatabaseSkeleton />;
  if (pageId === 'tabIzin') return <IzinSkeleton />;
  if (pageId === 'tabIzinPenugasanAdmin') return <WebNewAdminFormSkeleton />;
  if (pageId === 'tabKendalaPresensi') return <WebNewAdminFormSkeleton />;
  if (pageId === 'tabKendalaProduktivitas') return <WebNewAdminFormSkeleton />;
  if (pageId === 'tabKehadiranKegiatan') return <WebNewAdminFormSkeleton />;
  if (pageId === 'tabSkorSkp') return <WebNewSkorSkeleton />;
  if (pageId === 'tabSkorHukumanDisiplin') return <WebNewSkorSkeleton />;
  if (pageId === 'tabReport') return <LaporanSkeleton />;
  if (pageId === 'tabUnor') return <UnorSkeleton />;
  if (pageId === 'tabLog') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabAktivitas') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabLogPresensiInstansi') return <HistoryPageSkeleton accent="blue" />;
  if (pageId === 'tabReview') return <HistoryPageSkeleton accent="blue" />;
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
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [flyout, setFlyout] = useState<{ key: string; top: number; left: number } | null>(null);
  const flyoutRef = React.useRef<HTMLDivElement>(null);
  const flyoutCloseTimer = React.useRef<number | null>(null);
  const openFlyoutFor = (key: string, el: HTMLElement) => {
    if (flyoutCloseTimer.current) { window.clearTimeout(flyoutCloseTimer.current); flyoutCloseTimer.current = null; }
    const r = el.getBoundingClientRect();
    setFlyout({ key, top: r.top, left: r.right + 10 });
  };
  const scheduleCloseFlyout = () => {
    if (flyoutCloseTimer.current) window.clearTimeout(flyoutCloseTimer.current);
    flyoutCloseTimer.current = window.setTimeout(() => setFlyout(null), 140);
  };
  const cancelCloseFlyout = () => {
    if (flyoutCloseTimer.current) { window.clearTimeout(flyoutCloseTimer.current); flyoutCloseTimer.current = null; }
  };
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
    if (!flyout) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (flyoutRef.current?.contains(t)) return;
      const el = document.querySelector(`[data-flyout-key="${CSS.escape(flyout.key)}"]`);
      if (el && el.contains(t)) return;
      setFlyout(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFlyout(null); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [flyout]);

  React.useEffect(() => { if (isSidebarExpanded) setFlyout(null); }, [isSidebarExpanded]);

  const sidebarItems = React.useMemo<ResolvedSidebarItem[]>(() => {
    const resolved: ResolvedSidebarItem[] = [];
    for (const item of SIDEBAR_MENU) {
      if (item.kind === 'page') {
        const page = visiblePages.find(p => p.id === item.id);
        if (page) resolved.push({ kind: 'page', page });
      } else {
        const children = item.children
          .map(id => visiblePages.find(p => p.id === id))
          .filter((page): page is PageDef => Boolean(page));
        if (children.length > 0) {
          resolved.push({
            kind: 'group',
            key: item.key,
            label: item.label,
            icon: item.icon,
            tone: item.tone,
            children,
          });
        }
      }
    }
    return resolved;
  }, [visiblePages]);

  const activeParentKey = React.useMemo(() => {
    const parent = SIDEBAR_MENU.find(
      item => item.kind === 'group' && item.children.includes(activePage)
    );
    return parent && parent.kind === 'group' ? parent.key : null;
  }, [activePage]);

  React.useEffect(() => {
    if (!activeParentKey) return;
    setOpenGroups(prev => (prev.includes(activeParentKey) ? prev : [...prev, activeParentKey]));
  }, [activeParentKey]);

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
            <div className="sb-section">
              {sidebarItems.map((item) => {
                if (item.kind === 'page') {
                  const page = item.page;
                  const Icon = page.icon;
                  const isActive = page.id === activePage;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      className="sb-link"
                      data-tone={PAGE_TONES[page.id] || 'file'}
                      data-tip={!isExpanded ? page.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={!isExpanded ? page.label : undefined}
                      onClick={() => {
                        setActivePage(page.id);
                        setIsMobileMenuOpen(false);
                      }}
                      onMouseEnter={() => { if (page.id !== 'tabLogin') void loadPageModule(page.id); }}
                      onFocus={() => { if (page.id !== 'tabLogin') void loadPageModule(page.id); }}
                    >
                      <span className="sb-chip"><Icon aria-hidden="true" /></span>
                      <span className="sb-label">{page.label}</span>
                    </button>
                  );
                }

                const GroupIcon = item.icon;
                const isOpen = openGroups.includes(item.key);
                const isActiveGroup = item.children.some(page => page.id === activePage);
                return (
                  <React.Fragment key={item.key}>
                    <button
                      type="button"
                      className="sb-link sb-parent"
                      data-tone={item.tone}
                      data-active={isActiveGroup ? 'true' : undefined}
                      data-tip={!isExpanded ? item.label : undefined}
                      aria-expanded={isOpen}
                      aria-label={!isExpanded ? item.label : undefined}
                      data-flyout-key={item.key}
                      onMouseEnter={(e) => {
                        if (!isExpanded && window.innerWidth >= 1024) openFlyoutFor(item.key, e.currentTarget as HTMLElement);
                      }}
                      onMouseLeave={() => { if (!isExpanded && window.innerWidth >= 1024) scheduleCloseFlyout(); }}
                      onClick={(e) => {
                        if (!isExpanded) {
                          if (window.innerWidth >= 1024) {
                            openFlyoutFor(item.key, e.currentTarget as HTMLElement);
                          } else {
                            setIsSidebarExpanded(true);
                            setOpenGroups(prev => (prev.includes(item.key) ? prev : [...prev, item.key]));
                          }
                        } else {
                          setOpenGroups(prev => (
                            prev.includes(item.key)
                              ? prev.filter(key => key !== item.key)
                              : [...prev, item.key]
                          ));
                        }
                      }}
                    >
                      <span className="sb-chip"><GroupIcon aria-hidden="true" /></span>
                      <span className="sb-label">{item.label}</span>
                      <ChevronRight className="sb-chev" aria-hidden="true" />
                    </button>
                    <div className="sb-sub">
                      <div>
                        <div className="sb-sub-inner">
                          {item.children.map((sub) => {
                            const isSubActive = sub.id === activePage;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                className="sb-link sb-sublink"
                                aria-current={isSubActive ? 'page' : undefined}
                                aria-label={!isExpanded ? sub.label : undefined}
                                onClick={() => {
                                  setActivePage(sub.id);
                                  setIsMobileMenuOpen(false);
                                }}
                                onMouseEnter={() => { if (sub.id !== 'tabLogin') void loadPageModule(sub.id); }}
                                onFocus={() => { if (sub.id !== 'tabLogin') void loadPageModule(sub.id); }}
                              >
                                <span className="sb-sub-icon" aria-hidden="true"><sub.icon /></span>
                                <span className="sb-label">{sub.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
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
      {flyout && !isSidebarExpanded && (() => {
        const group = sidebarItems.find((it): it is Extract<ResolvedSidebarItem, {kind:'group'}> => it.kind === 'group' && it.key === flyout.key);
        if (!group) return null;
        return (
          <div
            ref={flyoutRef}
            onMouseEnter={cancelCloseFlyout}
            onMouseLeave={scheduleCloseFlyout}
            className="fixed z-[80] w-56 rounded-xl border border-white/10 shadow-2xl shadow-black/25 overflow-hidden"
            style={{ top: Math.min(flyout.top, window.innerHeight - 16 - (group.children.length * 38 + 44)), left: flyout.left, background: 'var(--shell-frame)', color: 'var(--sb-text)' }}
          >
            <div className="px-3.5 py-2.5 border-b border-white/10">
              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[color:var(--sb-group)]">{group.label}</p>
            </div>
            <div className="p-1.5">
              {group.children.map((sub) => {
                const isSubActive = sub.id === activePage;
                const SubIcon = sub.icon;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => { setActivePage(sub.id); setIsMobileMenuOpen(false); setFlyout(null); }}
                    onMouseEnter={() => { if (sub.id !== 'tabLogin') void loadPageModule(sub.id); }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${isSubActive ? 'bg-[var(--sb-pill)] text-white font-semibold shadow-sm' : 'text-[color:var(--sb-text)] hover:bg-white/8 hover:text-white'}`}
                  >
                    <span className={`w-7 h-7 rounded-md grid place-items-center shrink-0 ${isSubActive ? 'bg-[#073b6a] text-white border border-white/15' : 'bg-white/8 text-[color:var(--sb-chip-icon)] border border-white/10'}`}>
                      <SubIcon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0 text-left leading-snug truncate">{sub.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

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
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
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
