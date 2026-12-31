import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { listRows, lookupRows } from '../lib/api';
import { toast, toastError } from '../lib/feedback';
import { exportSheet } from '../lib/excel';
import { today } from '../lib/format';
import type { IconName } from '../data/icons';
import { useScope } from '../lib/session';
import type { Row } from '../types';
import Icon from './Icon';
import { Autocomplete, TextInput, type Choice } from './inputs';
import { PageButtons, useSlow } from './ui';

export const thisYear = Number(today().slice(0, 4));
export const YEARS: Choice[] = Array.from({ length: 8 }, (_, index) => String(thisYear - 5 + index)).map(year => ({ value: year, label: year }));
export const dayKey = (index: number) => `_${String(index).padStart(2, '0')}`;

/** Pilihan instansi; akun instansi sendiri langsung terkunci pada instansinya. */
export function useInstansi() {
  const scope = useScope();
  const [chosen, setChosen] = useState('');
  const [choices, setChoices] = useState<Choice[]>([]);
  useEffect(() => { lookupRows('/instansi').then(rows => setChoices(rows.map(row => ({ value: String(row.kode), label: String(row.nama ?? row.kode) }))), toastError); }, []);
  const value = scope.locked ? scope.kodeInstansi : chosen;
  return { value, choices, locked: scope.locked, name: choices.find(item => item.value === value)?.label || '', setValue: setChosen };
}

/** Daftar berhalaman dengan pencarian; params null berarti penyaring wajib belum lengkap. */
export function useBoardRows(endpoint: string, params: Row | null) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ search: '', page: 1, pageSize: 10 });
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState('');
  const key = params ? JSON.stringify(params) : '';
  const lastKey = useRef(key);
  // Penyaring berganti: kembali ke halaman pertama tanpa memuat halaman lama.
  const page = lastKey.current === key ? query.page : 1;
  useEffect(() => {
    if (lastKey.current !== key) { lastKey.current = key; setQuery(current => ({ ...current, page: 1 })); }
    if (!key) { setData({ items: [], total: 0 }); setLoading(false); return; }
    let active = true;
    setLoading(true);
    listRows(endpoint, { ...JSON.parse(key) as Row, search: query.search || undefined, pageSize: query.pageSize, pageNumber: page }).then(
      result => { if (active) { setData(result); setFailure(''); } },
      error => { if (active) { setData({ items: [], total: 0 }); setFailure(error instanceof Error ? error.message : 'Data gagal dimuat.'); } },
    ).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, key, page, query.search, query.pageSize, version]);
  const reload = useCallback(() => setVersion(current => current + 1), []);
  const search = () => { setQuery(current => ({ ...current, search: text.trim(), page: 1 })); reload(); };
  const all = async () => (await listRows(endpoint, { ...JSON.parse(key || '{}') as Row, search: query.search || undefined, pageSize: 100_000, pageNumber: 1 }, 180_000)).items;
  return { ...data, loading, failure, reload, search, all, text, setText: (value: string) => { setText(value); if (!value) setQuery(current => ({ ...current, search: '', page: 1 })); }, page, pageSize: query.pageSize, setPage: (next: number) => setQuery(current => ({ ...current, page: next })), setPageSize: (pageSize: number) => setQuery(current => ({ ...current, pageSize, page: 1 })) };
}
type BoardRows = ReturnType<typeof useBoardRows>;

/** Ekspor tabel pegawai × kolom (hari, bulan, atau tahun). */
export async function exportBoard(options: { rows: BoardRows; filename: string; sheetName: string; heading: string[]; columns: { key: string; label: string }[]; numeric: boolean }) {
  const items = await options.rows.all();
  if (!items.length) return toast('Tidak ada data untuk diekspor', 'warning');
  await exportSheet({
    filename: options.filename, sheetName: options.sheetName, heading: options.heading,
    columns: [{ header: 'No', width: 6, align: 'center' }, { header: 'Nama', width: 30 }, { header: 'NIP', width: 22 }, ...options.columns.map(column => ({ header: column.label, width: 9, align: 'center' as const }))],
    rows: items.map((row, index) => [index + 1, String(row.nama || '-'), String(row.nip || '-'), ...options.columns.map(column => options.numeric ? Number(row[column.key] || 0) : String(row[column.key] || '-'))]),
  });
}

export function BoardButton({ icon, label, busy, disabled, onClick }: { icon: IconName; label: string; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" title={label} aria-label={label} disabled={disabled || busy} onClick={onClick} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"><Icon name={busy ? 'loading' : icon} size="xl" /></button>;
}

type Props = {
  icon: IconName; title: string; description: string; tools: ReactNode;
  /** Pilihan waktu di kiri penyaring; lebar kolom instansi menyesuaikan. */
  period: ReactNode; instansi: ReturnType<typeof useInstansi>; instansiPlaceholder: string; instansiSpan: string; searchSpan: string;
  heading: string; subheading: string; aside?: ReactNode; rows: BoardRows; blocked?: string;
  columns: { key: string; label: string }[]; cellWidth: string; nameWidth: string; emptyIcon: IconName; empty: [title: string, text: string];
  cell: (row: Row, column: { key: string; label: string }, index: number) => ReactNode; rowTools?: (row: Row) => ReactNode;
};

/** Papan pegawai × waktu dengan kolom nama menempel, dipakai Skor dan Roster. */
export default function Board({ icon, title, description, tools, period, instansi, instansiPlaceholder, instansiSpan, searchSpan, heading, subheading, aside, rows, blocked, columns, cellWidth, nameWidth, emptyIcon, empty, cell, rowTools }: Props) {
  const slow = useSlow(rows.loading);
  const sticky = 'sticky z-20 border-r border-slate-200 bg-white px-3 py-2 group-hover/row:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:group-hover/row:bg-slate-700';
  const stickyHead = 'sticky left-0 z-40 border-r border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
  const skeletons = useMemo(() => Array.from({ length: Math.min(columns.length, 16) + 2 }), [columns.length]);
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="bg-primary-600 px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"><Icon name={icon} size="xl" /></span>
            <div className="min-w-0"><h1 className="truncate text-lg font-semibold text-white">{title}</h1><p className="mt-0.5 text-xs text-white/75 sm:text-sm">{description}</p></div>
          </div>
          <div className="flex items-center gap-2 sm:shrink-0">{tools}<BoardButton icon="refresh" label="Muat Ulang" busy={rows.loading} onClick={rows.reload} /></div>
        </div>
      </div>
      <div className="p-4 sm:p-6">
        <form onSubmit={event => { event.preventDefault(); rows.search(); }} className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="grid w-full flex-1 grid-cols-2 gap-3 lg:w-auto lg:grid-cols-12">
            {period}
            <div className={`col-span-2 ${instansiSpan}`}><Autocomplete value={instansi.value} options={instansi.choices} disabled={instansi.locked} clearable={!instansi.locked} placeholder={instansiPlaceholder} onChange={instansi.setValue} /></div>
            <div className={`col-span-2 ${searchSpan}`}><TextInput aria-label="Pencarian" value={rows.text} clearable placeholder="Cari nama atau NIP" onChange={rows.setText} suffix={<Icon name="magnify" size="lg" />} /></div>
          </div>
          <button type="submit" className="flex h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-4 text-sm font-semibold text-primary-700 transition hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300 dark:hover:bg-primary-950/70 sm:ml-auto sm:w-auto"><Icon name="magnify" /> Cari</button>
        </form>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{heading}</h2><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subheading}</p></div>{aside}</div>
        <div className="max-h-[65vh] overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-max min-w-full table-fixed" aria-busy={rows.loading}>
            <thead className="sticky top-0 z-30"><tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
              <th className={`${stickyHead} hidden w-12 text-center sm:table-cell`}>No.</th>
              <th className={`${stickyHead} w-44 text-left shadow-[4px_0_8px_-6px_rgba(15,23,42,0.35)] sm:left-12 sm:px-4 ${nameWidth}`}>Pegawai</th>
              {columns.map(column => <th key={column.key} className={`${cellWidth} border-r border-slate-200 bg-slate-50 px-2 py-3 text-center text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200`}>{column.label}</th>)}
            </tr></thead>
            <tbody className={`divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-800 ${rows.loading && rows.items.length ? 'opacity-60' : ''}`}>
              {slow && !rows.items.length ? Array.from({ length: 5 }, (_, index) => <tr key={index}>{skeletons.map((_item, position) => <td key={position} className="border-r border-slate-200 px-2 py-4 dark:border-slate-700"><div className="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" /></td>)}</tr>)
                : !rows.items.length ? <tr><td colSpan={columns.length + 2} className="px-4 py-14 text-center text-slate-500 dark:text-slate-400"><div className="jtl-pin"><Icon name={blocked ? 'filter-outline' : rows.failure ? 'alert-circle-outline' : emptyIcon} size={40} className="mx-auto !block opacity-40" /><p className="mt-2 text-sm font-medium">{blocked || (rows.loading ? 'Memuat data...' : rows.failure || empty[0])}</p>{!blocked && !rows.loading && <p className="mt-1 text-xs text-slate-400">{rows.failure ? 'Tekan Muat Ulang untuk mencoba lagi.' : empty[1]}</p>}</div></td></tr>
                : rows.items.map((row, index) => (
                  <tr key={String(row.id)} className="group/row transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    <td className={`${sticky} left-0 hidden text-center text-sm text-slate-700 dark:text-slate-300 sm:table-cell`}>{(rows.page - 1) * rows.pageSize + index + 1}.</td>
                    <td className={`${sticky} left-0 shadow-[4px_0_8px_-6px_rgba(15,23,42,0.35)] sm:left-12 sm:px-4`}><div className="flex items-center justify-between gap-2"><div className="min-w-0"><p title={String(row.nama || '')} className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{String(row.nama || '-')}</p><p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-500"><Icon name="card-account-details-outline" size="sm" />{String(row.nip || '-')}</p></div>{rowTools?.(row)}</div></td>
                    {columns.map((column, position) => <td key={column.key} className="border-r border-slate-200 p-1.5 dark:border-slate-700">{cell(row, column, position)}</td>)}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><span>Tampilkan</span><select aria-label="Jumlah baris per halaman" value={rows.pageSize} onChange={event => rows.setPageSize(Number(event.target.value))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">{[10, 25, 50, 100].map(size => <option key={size}>{size}</option>)}</select><span>Dari {rows.total} data</span></div>
          <PageButtons page={rows.page} last={Math.max(1, Math.ceil(rows.total / rows.pageSize))} onChange={rows.setPage} />
        </div>
      </div>
    </div>
  );
}

/** Sel nilai: klik untuk mengubah, tombol hapus muncul saat disorot. */
export function BoardCell({ value, className, style, label, editLabel, deleteLabel, onEdit, onDelete }: { value: string; className: string; style?: { background?: string }; label: string; editLabel: string; deleteLabel: string; onEdit?: () => void; onDelete?: () => void }) {
  const tool = 'pointer-events-auto flex h-6 w-6 items-center justify-center rounded';
  return (
    <div style={style} title={value} className={`group/cell relative rounded-lg border font-bold transition-shadow hover:shadow focus-within:ring-2 focus-within:ring-primary-500/40 ${className}`}>
      <button type="button" aria-label={label} disabled={!onEdit} onClick={onEdit} className="flex h-full w-full items-center justify-center px-1 outline-none"><span className="min-w-0 truncate">{value}</span></button>
      {onEdit && <span className="pointer-events-none absolute inset-0 hidden items-center justify-center gap-0.5 rounded-lg bg-white/90 group-hover/cell:flex group-focus-within/cell:flex dark:bg-slate-900/90">
        <button type="button" title={editLabel} aria-label={editLabel} onClick={onEdit} className={`${tool} text-slate-700 hover:bg-slate-200/80 dark:text-slate-200 dark:hover:bg-slate-700`}><Icon name="pencil" size="sm" /></button>
        {onDelete && <button type="button" title={deleteLabel} aria-label={deleteLabel} onClick={onDelete} className={`${tool} text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/60`}><Icon name="delete" size="sm" /></button>}
      </span>}
    </div>
  );
}
