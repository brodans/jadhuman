import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import Icon from '../components/Icon';
import { Autocomplete, DateInput } from '../components/inputs';
import type { IconName } from '../data/icons';
import { today } from '../lib/format';
import { useAdminLink } from '../lib/links';
import { clampPercent, num, type DashboardFilter, type Rank, type Stat, type Summary, type Task } from './model';

export const TITLE = 'font-semibold text-slate-800 dark:text-slate-100';
export const HINT = 'text-xs leading-relaxed text-slate-500 dark:text-slate-400';
export const COUNT = 'shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-300';
export const PULSE = 'animate-pulse rounded bg-slate-100 dark:bg-slate-700';
const EMPTY_BOX = 'flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400';

export function Card({ padding = 'p-4 sm:p-6', className = '', children }: { padding?: string; className?: string; children: ReactNode }) {
  return <div className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800 ${padding} ${className}`}>{children}</div>;
}

type GoProps = { href?: string; onClick?: () => void; className: string; active?: string; style?: CSSProperties; title?: string; label?: string; children: ReactNode; onHover?: (inside: boolean) => void };

/** Bungkus yang menjadi tombol rincian, tautan ke halaman terkait, atau teks biasa bila tidak ada tujuannya. */
export function Go({ href, onClick, className, active = '', style, title, label, children, onHover }: GoProps) {
  const link = useAdminLink()(href);
  const hover = onHover && { onMouseEnter: () => onHover(true), onMouseLeave: () => onHover(false), onFocus: () => onHover(true), onBlur: () => onHover(false) };
  const shared = { style, title, 'aria-label': label, ...hover };
  const live = `focus-visible:outline-2 focus-visible:outline-primary-500 ${className} ${active}`;
  if (onClick) return <button type="button" aria-haspopup="dialog" onClick={onClick} className={`cursor-pointer ${live}`} {...shared}>{children}</button>;
  if (link) return <a {...link} className={live} {...shared}>{children}</a>;
  return <div className={className} {...shared}>{children}</div>;
}

/* ── Kepala halaman ─────────────────────────────────────────────────── */

const time = (value: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const shortDate = (value: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00+07:00`));
const HEAD_BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:border-primary-300 hover:text-primary-600 disabled:opacity-40 max-sm:flex-1 dark:border-slate-700 dark:text-slate-200 dark:hover:text-primary-300';

type HeadProps = { title: string; description: string; data: Summary | null; loading: boolean; filter: DashboardFilter; personal?: boolean; superadmin?: boolean; onFilter: (filter: DashboardFilter) => void; onRefresh: () => void };

export function DashboardHead({ title, description, data, loading, filter, personal, superadmin, onFilter, onRefresh }: HeadProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filter);
  const options = (data?.pilihan || []).map(item => ({ value: String(item.kode), label: item.nama }));
  const chosen = options.find(item => item.value === String(filter.kodeInstansi || ''))?.label;
  const place = superadmin ? chosen || 'Semua instansi' : data?.lingkup?.nama || 'Instansi Anda';
  const minutes = data?.berlakuHingga ? Math.round((new Date(data.berlakuHingga).getTime() - new Date(data.dihitungPada).getTime()) / 60_000) : 0;
  const toggle = () => { setDraft(filter); setOpen(current => !current); };
  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-linear-to-br from-primary-50 via-white to-white p-4 shadow-sm sm:p-6 dark:border-slate-700 dark:from-primary-950/60 dark:via-slate-800 dark:to-slate-800">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-primary-600 sm:text-xs dark:text-primary-300">Webadmin · Presensi Ponorogo</p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">{title}</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"><Icon name="calendar-today" size="sm" /> {shortDate(data?.filter.tanggal || filter.tanggal)}</span>
              {!personal && <span title={place} className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><Icon name="office-building-outline" size="sm" /> <span className="min-w-0 break-words">{place}</span></span>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span aria-live="polite" className="max-sm:basis-full">{loading ? 'Menghitung ringkasan…' : data ? `Diperbarui ${time(data.dihitungPada)} WIB${data.berlakuHingga ? ` · berikutnya ${time(data.berlakuHingga)}` : ''}` : ''}</span>
              {!personal && <button type="button" aria-expanded={open} aria-controls={panelId} onClick={toggle} className={HEAD_BUTTON}><Icon name="filter-variant" /> Filter <Icon name={open ? 'chevron-up' : 'chevron-down'} /></button>}
              <button type="button" disabled={loading} onClick={onRefresh} title={minutes > 0 ? `Angka dihitung ulang tiap ${minutes} menit; halaman memuat sendiri snapshot berikutnya` : 'Muat ulang snapshot'} className={HEAD_BUTTON}><Icon name="refresh" /> Muat ulang</button>
            </div>
          </div>
        </div>
      </div>
      {!personal && open && (
        <div id={panelId} className="animate-fade-in">
          <Card padding="p-4 sm:p-5">
            <form onSubmit={event => { event.preventDefault(); setOpen(false); onFilter(draft); }} className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <DateInput label="Tanggal ringkasan" required max={today()} value={draft.tanggal} onChange={tanggal => setDraft(current => ({ ...current, tanggal }))} />
              {superadmin
                ? <Autocomplete label="Instansi" placeholder="Semua instansi yang ditampilkan" options={options} value={draft.kodeInstansi || ''} onChange={kodeInstansi => setDraft(current => ({ ...current, kodeInstansi }))} />
                : <div><span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">Instansi</span><div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-200">{place}</div></div>}
              <button type="submit" disabled={loading || !draft.tanggal} className="min-h-11 rounded-lg bg-primary-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-50">Tampilkan</button>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}

/* ── Kartu angka ────────────────────────────────────────────────────── */

const STAT_ICONS: Record<string, IconName> = { wajib: 'account-group-outline', hadir: 'account-check-outline', belum: 'account-alert-outline', terlambat: 'timer-alert-outline', izin: 'calendar-account-outline' };

export function StatCard({ stat, loading, share, shareLabel, color = 'var(--viz-seri-1)', onSelect }: { stat: Stat; loading: boolean; share?: number; shareLabel?: string; color?: string; onSelect?: (stat: Stat) => void }) {
  if (loading) return <Card padding="" className="h-full"><div aria-label="Memuat ringkasan" className="space-y-4 p-4 sm:p-5"><div className={`h-4 w-28 max-w-full ${PULSE}`} /><div className={`h-9 w-20 ${PULSE}`} /><div className={`h-1.5 w-full ${PULSE}`} /></div></Card>;
  return (
    <Card padding="" className="h-full">
      <Go href={stat.href} onClick={onSelect && (() => onSelect(stat))} title={stat.keterangan || `Lihat rincian ${stat.label.toLowerCase()}`} style={{ '--nada': color } as CSSProperties}
        className="flex h-full w-full flex-col rounded-xl p-3.5 text-left transition sm:p-5" active="hover:bg-slate-50 dark:hover:bg-slate-700/30">
        <span className="flex w-full items-start justify-between gap-2">
          <span className="min-w-0 text-[13px] font-medium leading-snug text-slate-600 sm:text-sm dark:text-slate-400">{stat.label}</span>
          <span className="viz-icon grid size-8 shrink-0 place-items-center rounded-lg sm:size-9"><Icon name={STAT_ICONS[stat.key] || 'chart-box-outline'} size="lg" /></span>
        </span>
        <span className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-slate-800 sm:text-3xl dark:text-slate-100">{num(stat.nilai)}</span>
        <span className="mt-auto block w-full pt-3">
          {share !== undefined
            ? <><span className="viz-track block h-1.5 overflow-hidden rounded-full"><span className="viz-fill block h-full rounded-full" style={{ width: `${clampPercent(share)}%` }} /></span><span className="mt-2 block text-xs text-slate-500 dark:text-slate-400"><b className="font-semibold text-slate-700 dark:text-slate-200">{num(share)}%</b> {shareLabel}</span></>
            : stat.keterangan && <span className={`block ${HINT}`}>{stat.keterangan}</span>}
          {onSelect && <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary-700 dark:text-primary-300">Lihat rincian <Icon name="arrow-right" size="sm" /></span>}
        </span>
      </Go>
    </Card>
  );
}

/* ── Daftar kehadiran per OPD atau unit ─────────────────────────────── */

const rankNote = (rank: Rank) => rank.persentase === null ? 'Tidak ada jadwal masuk'
  : [`Wajib ${num(rank.wajib)}`, `masuk ${num(rank.hadir)}`, rank.belum && `belum ${num(rank.belum)}`, rank.izin && `izin ${num(rank.izin)}`].filter(Boolean).join(' · ');

function RankList({ items, loading, rows = 5, start, wide, empty, onSelect }: { items: Rank[]; loading: boolean; rows?: number; start?: number; wide?: boolean; empty: string; onSelect: (rank: Rank) => void }) {
  const columns = wide ? 'md:grid-cols-2 md:gap-x-8' : '';
  if (loading) return <ul aria-label="Memuat daftar" className={`grid gap-4 p-2 ${columns}`}>{Array.from({ length: rows }, (_, index) => <li key={index} className="space-y-2"><div className={`h-3.5 w-2/3 ${PULSE}`} /><div className={`h-2 w-full ${PULSE}`} /></li>)}</ul>;
  if (!items.length) return <p className={EMPTY_BOX}>{empty}</p>;
  return (
    <ol className={`grid gap-1 ${columns}`}>
      {items.map((rank, index) => (
        <li key={rank.kode} className="min-w-0">
          <Go onClick={() => onSelect(rank)} title={`${rank.nama}: ${rank.persentase === null ? 'tidak ada jadwal masuk' : `${num(rank.persentase)}% kehadiran · ${rankNote(rank)}`}`} className="group flex min-h-11 w-full items-start gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700/30">
            {start !== undefined && <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-500 dark:bg-slate-700 dark:text-slate-300">{start + index}</span>}
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words text-sm font-medium text-slate-700 group-hover:text-primary-600 dark:text-slate-200 dark:group-hover:text-primary-300">{rank.nama}</span><span className="shrink-0 text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{rank.persentase === null ? '—' : `${num(rank.persentase)}%`}</span></span>
              <span className="viz-track mt-1.5 block h-2 overflow-hidden rounded-full"><span className="viz-fill block h-full rounded-full" style={{ width: `${clampPercent(rank.persentase)}%` }} /></span>
              <span className="mt-1 block text-[11px] text-slate-500 sm:truncate dark:text-slate-400">{rankNote(rank)}</span>
            </span>
            <Icon name="chevron-right" className="mt-0.5 text-slate-500" />
          </Go>
        </li>
      ))}
    </ol>
  );
}

const RANK_HEAD = 'mb-2 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400';

export function OpdRanking({ highest, lowest, total, loading, onSelect }: { highest: Rank[]; lowest: Rank[]; total: number; loading: boolean; onSelect: (rank: Rank) => void }) {
  const empty = 'Belum ada OPD dengan jadwal masuk.';
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className={TITLE}>Peringkat kehadiran OPD</h2><p className={`mt-1 ${HINT}`}>Persentase presensi masuk terhadap jadwal masuk hari ini. Klik OPD untuk membuka rinciannya.</p></div>
        {!loading && total > 0 && <span className={COUNT}>{num(total)} OPD</span>}
      </div>
      <div className="mt-4 grid flex-1 gap-x-8 gap-y-6 max-sm:-mx-2 md:grid-cols-2">
        <section className="min-w-0"><h3 className={RANK_HEAD}><Icon name="trending-up" size="sm" /> Lima tertinggi</h3><RankList items={highest} loading={loading} start={1} empty={empty} onSelect={onSelect} /></section>
        <section className="min-w-0"><h3 className={RANK_HEAD}><Icon name="trending-down" size="sm" /> Lima terendah</h3><RankList items={[...lowest].reverse()} loading={loading} empty={empty} onSelect={onSelect} /></section>
      </div>
    </Card>
  );
}

const LOW_PERCENT = 80;
const UNIT_LIMIT = 8;
const MORE = 'text-sm font-medium text-primary-600 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-500/10';

export function UnitRanking({ items, loading, onSelect }: { items: Rank[]; loading: boolean; onSelect: (rank: Rank) => void }) {
  const [all, setAll] = useState(false);
  const scheduled = items.filter((item): item is Rank & { persentase: number } => item.persentase !== null);
  const sorted: Rank[] = [...[...scheduled].sort((a, b) => a.persentase - b.persentase || a.nama.localeCompare(b.nama)), ...items.filter(item => item.persentase === null)];
  const due = scheduled.reduce((sum, item) => sum + item.wajib, 0);
  const present = scheduled.reduce((sum, item) => sum + item.hadir, 0);
  const facts = [['Unit kerja', num(items.length)], ['Kehadiran instansi', due ? `${Math.round(present / due * 100)}%` : '—'], [`Di bawah ${LOW_PERCENT}%`, num(scheduled.filter(item => item.persentase < LOW_PERCENT).length)]];
  return (
    <Card padding="" className="flex h-full flex-col">
      <div className="p-4 pb-3 sm:p-5 sm:pb-3"><h2 className={TITLE}>Kehadiran per unit kerja</h2><p className={`mt-1 ${HINT}`}>Diurutkan dari persentase terendah. Pilih unit untuk melihat status dan rincian pegawainya.</p></div>
      <div className="flex-1 px-2 pb-3 sm:px-3"><RankList items={all ? sorted : sorted.slice(0, UNIT_LIMIT)} loading={loading} rows={UNIT_LIMIT} wide={loading || items.length > 3} empty="Belum ada pegawai berjadwal pada instansi ini." onSelect={onSelect} /></div>
      {!loading && items.length > 0 && <>
        {items.length > UNIT_LIMIT && <button type="button" onClick={() => setAll(current => !current)} className={`mx-4 min-h-11 rounded-lg py-2 ${MORE}`}>{all ? 'Ringkas daftar' : `Lihat semua unit (${num(items.length)})`}</button>}
        <dl className="mt-2 grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 text-center dark:divide-slate-700 dark:border-slate-700">{facts.map(([label, value]) => <div key={label} className="flex flex-col justify-between px-2 py-3"><dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 text-lg font-semibold text-slate-800 dark:text-slate-100">{value}</dd></div>)}</dl>
      </>}
    </Card>
  );
}

/* ── Daftar tindak lanjut ───────────────────────────────────────────── */

type TaskProps = { title: string; subtitle: string; icon: IconName; items: Task[]; loading: boolean; emptyTitle: string; empty: string; emptyHref?: string; emptyAction?: string; grid?: boolean; limit?: number };

export function TaskList({ title, subtitle, icon, items, loading, emptyTitle, empty, emptyHref, emptyAction, grid, limit = 5 }: TaskProps) {
  const [all, setAll] = useState(false);
  const more = useAdminLink()(emptyHref);
  return (
    <Card padding="" className="flex h-full flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5 dark:border-slate-700">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300"><Icon name={icon} size="lg" /></span>
          <div className="min-w-0"><h2 className={TITLE}>{title}</h2><p className={`mt-1 ${HINT}`}>{subtitle}</p></div>
        </div>
        {!loading && items.length > 0 && <span className={COUNT}>{num(items.length)}</span>}
      </div>
      {loading ? <div aria-label="Memuat daftar" className={`grid gap-3 p-4 sm:p-5 ${grid ? 'sm:grid-cols-2 xl:grid-cols-3' : ''}`}>{Array.from({ length: grid ? 6 : 4 }, (_, index) => <div key={index} className={`h-14 ${PULSE}`} />)}</div>
        : !items.length ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"><Icon name="check-decagram-outline" size="2xl" /></span>
            <p className="font-medium text-slate-700 dark:text-slate-200">{emptyTitle}</p>
            <p className="max-w-72 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
            {more && <a {...more} className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:border-primary-300 hover:text-primary-600 dark:border-slate-600 dark:text-slate-200 dark:hover:text-primary-300">{emptyAction || 'Buka daftar'}</a>}
          </div>
        ) : (
          <ul className={grid ? 'grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3' : 'flex-1 divide-y divide-slate-100 dark:divide-slate-700'}>
            {(all ? items : items.slice(0, limit)).map((task, index) => (
              <li key={`${task.id}-${index}`} className="min-w-0">
                <Go href={task.href} className={`group flex h-full items-start justify-between gap-3 ${grid ? 'rounded-lg border border-slate-100 p-3.5 transition dark:border-slate-700' : 'px-4 py-3.5 sm:px-5'}`} active={grid ? 'hover:border-primary-200 hover:bg-primary-50/40 dark:hover:border-primary-800 dark:hover:bg-slate-700/30' : 'hover:bg-slate-50 dark:hover:bg-slate-700/30'}>
                  <span className="min-w-0"><span className="line-clamp-2 text-sm font-medium text-slate-700 dark:text-slate-200">{task.judul}</span><span className={`mt-1 block ${HINT}`}>{task.keterangan}</span></span>
                  <span className="max-w-28 shrink-0 rounded-md bg-primary-50 px-2 py-1 text-center text-xs font-semibold tabular-nums text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">{task.status || num(task.jumlah)}</span>
                </Go>
              </li>
            ))}
          </ul>
        )}
      {!loading && items.length > limit && <button type="button" onClick={() => setAll(current => !current)} className={`mt-auto min-h-11 w-full border-t border-slate-100 p-3 dark:border-slate-700 ${MORE}`}>{all ? 'Ringkas daftar' : `Lihat semua (${num(items.length)})`}</button>}
    </Card>
  );
}
