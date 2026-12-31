import { useCallback, useEffect, useRef, useState } from 'react';
import AdminPage from '../components/AdminPage';
import Icon from '../components/Icon';
import { ArrivalChart, Composition } from '../dashboard/charts';
import DetailDialog from '../dashboard/DetailDialog';
import { STATUS, blankStats, readSummary, shareOf, type DashboardFilter, type DetailStart, type Rank, type Role, type Stat, type StatusKey, type Summary } from '../dashboard/model';
import { OpdTable } from '../dashboard/OpdTable';
import { DashboardHead, OpdRanking, StatCard, TaskList, UnitRanking } from '../dashboard/parts';
import { PresenceCalendar, TodayCard } from '../dashboard/Personal';
import { ADMIN_PAGES } from '../data/menu';
import { errorMessage } from '../lib/api';
import { today } from '../lib/format';
import { openPath } from '../lib/links';
import { useScope } from '../lib/session';

const { path: PATH, label: TITLE } = ADMIN_PAGES.tabDashboardAdmin;
const COMPUTE_POLL_MS = 5_000;
const COMPUTE_LIMIT_MS = 6 * 60_000;
const UPDATE_POLL_MS = 15_000;
const MIN_REFRESH_MS = 60_000;

/** Beranda Fitur Admin, mengikuti Dashboard web admin Webadmin. */
export default function Dashboard() {
  return <AdminPage title={TITLE}><DashboardView /></AdminPage>;
}

function filterFromUrl(): DashboardFilter {
  const params = new URLSearchParams(window.location.search);
  const date = params.get('tanggal') || '';
  return { tanggal: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today(), kodeInstansi: params.get('kodeInstansi') || '' };
}

/** Filter tersimpan di alamat halaman, sehingga tombol kembali mengembalikan filter sebelumnya. */
function useUrlFilter() {
  const [filter, setFilter] = useState(filterFromUrl);
  useEffect(() => {
    const sync = () => {
      // Tombol kembali sedang menutup jendela rincian; filternya tidak berubah.
      if (window.location.pathname !== PATH || (window as { customBackHandlers?: unknown[] }).customBackHandlers?.length) return;
      const next = filterFromUrl();
      setFilter(current => current.tanggal === next.tanggal && current.kodeInstansi === next.kodeInstansi ? current : next);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const apply = (next: DashboardFilter) => openPath(`${PATH}?${new URLSearchParams({ tanggal: next.tanggal, ...(next.kodeInstansi ? { kodeInstansi: next.kodeInstansi } : {}) })}`);
  return [filter, apply] as const;
}

type LoadState = { data: Summary | null; phase: 'idle' | 'load' | 'refresh'; computing: boolean; error: string };

/** Memuat ringkasan, menunggu selama server masih menghitung, lalu memperbarui diri saat masa berlakunya habis. */
function useSummary(filter: DashboardFilter) {
  const [state, setState] = useState<LoadState>({ data: null, phase: 'load', computing: false, error: '' });
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const turn = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  const load = useCallback((fresh: boolean) => {
    const mine = ++turn.current;
    const began = Date.now();
    window.clearTimeout(timer.current);
    setStartedAt(began);
    setState(current => ({ data: fresh ? null : current.data, phase: fresh || !current.data ? 'load' : 'refresh', computing: false, error: '' }));
    const attempt = async () => {
      try {
        const data = await readSummary(filter);
        if (mine !== turn.current) return;
        if (!data) {
          if (Date.now() - began > COMPUTE_LIMIT_MS) throw new Error('Perhitungan dashboard terlalu lama. Coba lagi beberapa saat lagi.');
          setState(current => ({ ...current, computing: true }));
          timer.current = window.setTimeout(() => void attempt(), COMPUTE_POLL_MS);
          return;
        }
        setState({ data, phase: 'idle', computing: false, error: '' });
        const left = new Date(data.berlakuHingga || '').getTime() - Date.now();
        const wait = data.memperbarui ? UPDATE_POLL_MS : Number.isFinite(left) ? Math.max(left, MIN_REFRESH_MS) : 0;
        if (wait) timer.current = window.setTimeout(() => load(false), wait);
      } catch (error) {
        if (mine === turn.current) setState(current => ({ ...current, phase: 'idle', computing: false, error: errorMessage(error, 'Dashboard gagal dimuat.') }));
      }
    };
    void attempt();
  }, [filter]);

  useEffect(() => {
    load(true);
    return () => { turn.current += 1; window.clearTimeout(timer.current); };
  }, [load]);
  return { ...state, startedAt, reload: () => load(false) };
}

function DashboardView() {
  const scope = useScope();
  const [filter, setFilter] = useUrlFilter();
  const { data, phase, computing, error, startedAt, reload } = useSummary(filter);
  const [detail, setDetail] = useState<{ filter: DashboardFilter; start: DetailStart } | null>(null);
  const role: Role = data?.role || (scope.isPegawai ? 'pegawai' : scope.allInstansi ? 'superadmin' : 'admin-opd');
  const loading = phase === 'load' && !data;
  const open = (start: DetailStart) => { if (data) setDetail({ filter: data.filter, start }); };
  useEffect(() => setDetail(null), [filter]);
  const view = { data, loading, filter, onFilter: setFilter, onRefresh: reload, open };
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy={phase !== 'idle'}>
      {phase !== 'idle' && <div role="progressbar" aria-label="Memuat dashboard" className="sticky top-0 z-10 h-1 overflow-hidden rounded-full bg-primary-100 dark:bg-primary-950/50"><div className="viz-progress h-full w-1/3 rounded-full bg-primary-500" /></div>}
      {(loading || computing) && <WaitNote computing={computing} superadmin={role === 'superadmin'} startedAt={startedAt} />}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          <div className="min-w-0 text-sm"><p className="font-semibold">{data ? 'Angka terbaru belum dapat dimuat' : 'Dashboard belum dapat ditampilkan'}</p><p className="mt-0.5 break-words">{error}{data ? ' Menampilkan angka terakhir yang berhasil dimuat.' : ''}</p></div>
          <button type="button" onClick={reload} className="min-h-11 rounded-lg border border-current px-4 py-2 text-sm max-sm:w-full">Coba lagi</button>
        </div>
      )}
      {data?.memperbarui && !error && <p role="status" className="text-xs text-slate-500 dark:text-slate-400"><Icon name="refresh" size="sm" /> Menampilkan angka terakhir; versi terbaru sedang dihitung dan akan muncul otomatis.</p>}
      {!!data?.peringatan?.length && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">Sebagian data belum dapat dimuat: {data.peringatan.join(', ')}. Bagian lain tetap ditampilkan.</p>}
      <div className={`space-y-4 transition-opacity duration-200 sm:space-y-5 ${phase === 'refresh' ? 'opacity-60' : ''}`}>
        {role === 'pegawai' ? <PersonalView {...view} /> : <OfficeView {...view} superadmin={role === 'superadmin'} />}
      </div>
      {detail && <DetailDialog {...detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function WaitNote({ computing, superadmin, startedAt }: { computing: boolean; superadmin: boolean; startedAt: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = () => setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-primary-100 bg-primary-50/70 px-4 py-3 text-sm text-primary-800 dark:border-primary-900/60 dark:bg-primary-950/30 dark:text-primary-200">
      <Icon name="loading" /> <span className="min-w-0 font-medium">{computing ? 'Server sedang menghitung data presensi' : 'Memuat dashboard'}…</span>
      <span aria-hidden="true" className="tabular-nums opacity-80">{seconds} dtk</span>
      {(computing || seconds >= 8) && <span className="basis-full text-xs opacity-80">{superadmin ? 'Pemuatan pertama untuk seluruh OPD bisa memakan beberapa menit. Setelah itu angka diambil dari cache dan tampil seketika.' : 'Halaman akan terisi otomatis begitu perhitungan selesai.'}</span>}
    </div>
  );
}

type ViewProps = { data: Summary | null; loading: boolean; filter: DashboardFilter; onFilter: (filter: DashboardFilter) => void; onRefresh: () => void; open: (start: DetailStart) => void };
const statsOf = (data: Summary | null, role: Role) => data?.kartu?.length ? data.kartu : blankStats(role);

/** Tampilan Superadmin (seluruh OPD) dan Admin OPD (satu instansi). */
function OfficeView({ data, loading, filter, onFilter, onRefresh, open, superadmin }: ViewProps & { superadmin: boolean }) {
  const stats = statsOf(data, superadmin ? 'superadmin' : 'admin-opd');
  const single = !superadmin || !!data?.filter.kodeInstansi;
  const openStat = (stat: Stat) => open({ label: stat.label, metrik: stat.key });
  const openStatus = (status: StatusKey) => open({ label: STATUS[status].label, status });
  const openRank = (rank: Rank) => open({ label: 'Kehadiran', kelompok: { kode: rank.kode, nama: rank.nama } });
  const odd = stats.length % 2 === 1;
  return (
    <>
      <DashboardHead data={data} loading={loading} filter={filter} superadmin={superadmin} onFilter={onFilter} onRefresh={onRefresh}
        title={superadmin ? 'Dashboard Superadmin' : 'Dashboard Admin OPD'} description={superadmin ? 'Pantau kehadiran dan tindak lanjut di seluruh OPD.' : 'Kehadiran instansi dan pekerjaan yang perlu ditangani.'} />
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${stats.length > 4 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'} ${odd ? '[&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1' : ''}`}>
        {stats.map(stat => <StatCard key={stat.key} stat={stat} loading={loading} {...shareOf(stat, stats)} onSelect={data ? openStat : undefined} />)}
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(17rem,1fr)_minmax(0,1.75fr)]">
        <Composition title="Status presensi" subtitle={superadmin ? 'Dihitung dari jadwal yang sudah jatuh tempo.' : 'Pegawai instansi Anda, dari jadwal yang sudah jatuh tempo.'} items={data?.komposisi || []} waiting={data?.menunggu} loading={loading} onSelect={data ? openStatus : undefined} />
        <ArrivalChart items={data?.sebaranMasuk || []} loading={loading} onSelect={data ? (rentang, label) => open({ label, rentang }) : undefined} subtitle={!superadmin ? 'Pegawai instansi Anda, per 15 menit.' : single ? 'Pegawai instansi terpilih, per 15 menit.' : 'Seluruh OPD yang ditampilkan, per 15 menit.'} />
      </div>
      {single ? <UnitRanking items={data?.rekapUnor || []} loading={loading} onSelect={openRank} />
        : <OpdRanking highest={(data?.rekapOpd || []).filter(rank => rank.persentase !== null).slice(0, 5)} lowest={data?.rekapOpdTerendah || []} total={data?.rekapOpdTotal || 0} loading={loading} onSelect={openRank} />}
      {superadmin ? <>
        <OpdTable data={data} loading={loading} onSelect={single ? () => open({ label: 'Kehadiran' }) : openRank} />
        <TaskList grid limit={9} icon="bell-alert-outline" title="Perlu perhatian" subtitle="OPD dengan presensi belum lengkap, jadwal belum diatur, atau catatan kendala teknis." emptyTitle="Tidak ada yang perlu diperiksa" empty="Seluruh OPD tidak memiliki presensi atau jadwal yang perlu ditindaklanjuti." items={data?.tindakan || []} loading={loading} />
      </> : (
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <TaskList icon="clipboard-clock-outline" title="Antrean verifikasi" subtitle="Pengajuan izin, cuti, dan penugasan yang masih menunggu. Persetujuan mengikuti hak akses Anda." emptyTitle="Antrean kosong" empty="Tidak ada pengajuan izin, cuti, atau penugasan yang menunggu verifikasi." emptyHref="/absensi/ijin-cuti-pegawai" emptyAction="Buka daftar izin / cuti" items={data?.antrean || []} loading={loading} />
          <TaskList icon="account-search-outline" title="Perlu diperiksa" subtitle="Periksa kelengkapan jadwal terlebih dahulu. Belum presensi tidak otomatis berarti alpa." emptyTitle="Semua beres" empty="Tidak ada pegawai dengan jadwal atau presensi yang perlu diperiksa." items={data?.tindakan || []} loading={loading} />
        </div>
      )}
    </>
  );
}

function PersonalView({ data, loading, filter, onFilter, onRefresh }: ViewProps) {
  return (
    <>
      <DashboardHead personal title="Presensi saya" description="Status hari ini dan ringkasan kehadiran pribadi Anda." data={data} loading={loading} filter={filter} onFilter={onFilter} onRefresh={onRefresh} />
      <TodayCard data={data} loading={loading} />
      <section>
        <h2 className="mb-3 font-semibold text-slate-800 dark:text-slate-100">Ringkasan bulan ini</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{statsOf(data, 'pegawai').map(stat => <StatCard key={stat.key} stat={stat} loading={loading} />)}</div>
      </section>
      <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <PresenceCalendar items={data?.tren || []} month={data?.filter.bulan} loading={loading} />
        <Composition title="Komposisi hari kerja" subtitle="Seluruh hari berjadwal pada bulan ini." items={data?.komposisi || []} waiting={data?.menunggu} waitingHref={data?.komposisi?.[0]?.href} loading={loading} />
      </div>
      <TaskList icon="file-document-outline" title="Pengajuan saya" subtitle="Izin, cuti, dan penugasan pada bulan berjalan." emptyTitle="Belum ada pengajuan" empty="Izin, cuti, atau penugasan yang Anda ajukan bulan ini akan tampil di sini." items={data?.pengajuan || []} loading={loading} />
    </>
  );
}
