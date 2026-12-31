import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { errorMessage } from '../lib/api';
import { clampPercent, num, readRanking, type Rank, type Summary } from './model';
import { Card, HINT, PULSE, TITLE } from './parts';

const PAGE_SIZE = 10;
const COLUMNS = [{ key: 'nama', label: 'OPD' }, { key: 'wajib', label: 'Wajib' }, { key: 'hadir', label: 'Masuk' }, { key: 'belum', label: 'Belum' }, { key: 'izin', label: 'Izin' }, { key: 'persentase', label: 'Kehadiran' }] as const;
type ColumnKey = typeof COLUMNS[number]['key'];
type View = { page: number; keyword: string; sort: ColumnKey; order: 'asc' | 'desc' };
const FIRST: View = { page: 1, keyword: '', sort: 'persentase', order: 'desc' };
const wideOnly = (key: ColumnKey) => key !== 'nama' && key !== 'persentase';
const PAGER = 'min-h-11 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-primary-300 hover:text-primary-600 disabled:pointer-events-none disabled:opacity-40 sm:min-h-9 dark:border-slate-700 dark:text-slate-200 dark:hover:text-primary-300';

/** Rekap seluruh OPD; pencarian, urutan, dan halaman dikerjakan server. */
export function OpdTable({ data, loading, onSelect }: { data: Summary | null; loading: boolean; onSelect: (rank: Rank) => void }) {
  const [view, setView] = useState(FIRST);
  const [rows, setRows] = useState<Rank[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const turn = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  // Ringkasan baru: kembali ke halaman pertama yang sudah ikut terkirim.
  useEffect(() => {
    turn.current += 1;
    window.clearTimeout(timer.current);
    setView(FIRST);
    setRows(data?.rekapOpd || []);
    setTotal(data?.rekapOpdTotal || 0);
    setBusy(false);
    setFailure('');
    return () => { turn.current += 1; window.clearTimeout(timer.current); };
  }, [data]);

  const load = async (next: View) => {
    if (!data) return;
    const mine = ++turn.current;
    setBusy(true);
    setFailure('');
    try {
      const result = await readRanking(data.filter, { halaman: next.page, cari: next.keyword, urut: next.sort, arah: next.order });
      if (mine !== turn.current) return;
      setRows(result?.items || []);
      setTotal(result?.total ?? 0);
    } catch (error) {
      if (mine === turn.current) setFailure(errorMessage(error, 'Daftar OPD gagal dimuat.'));
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  };
  const go = (patch: Partial<View>, delay = 0) => {
    const next = { ...view, page: 1, ...patch };
    setView(next);
    window.clearTimeout(timer.current);
    if (delay) timer.current = window.setTimeout(() => void load(next), delay); else void load(next);
  };
  const sortBy = (key: ColumnKey) => go(view.sort === key ? { order: view.order === 'asc' ? 'desc' : 'asc' } : { sort: key, order: key === 'nama' ? 'asc' : 'desc' });
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const note = data?.catatanPersentase || '';

  return (
    <Card padding="" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div><h2 className={TITLE}>Rekap kehadiran per OPD</h2><p className={`mt-1 ${HINT}`}>Urut persentase laporan · {total ? `${num(total)} OPD` : 'seluruh OPD yang ditampilkan'}. Klik judul kolom untuk mengurutkan.</p></div>
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Cari OPD pada rekap</span>
          <Icon name="magnify" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="search" placeholder="Cari OPD…" value={view.keyword} onChange={event => go({ keyword: event.target.value }, 350)} className="min-h-11 w-full rounded-lg border border-slate-200 bg-transparent py-2 pl-9 pr-3 text-base focus:border-primary-500 focus:outline-none sm:min-h-10 sm:text-sm dark:border-slate-600" />
        </label>
      </div>
      {loading ? <div className="space-y-3 px-4 pb-5 sm:px-5">{Array.from({ length: 6 }, (_, index) => <div key={index} className={`h-9 ${PULSE}`} />)}</div>
        : failure ? <p role="alert" className="p-10 text-center text-sm text-red-700 dark:text-red-300">{failure} <button type="button" onClick={() => void load(view)} className="min-h-11 underline">Coba lagi</button></p>
        : !rows.length ? <p className="mx-4 mb-5 flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500 sm:mx-5 dark:border-slate-700 dark:text-slate-400">{busy ? 'Memuat…' : 'Belum ada data OPD sesuai filter.'}</p>
        : <>
          <table aria-busy={busy} className={`w-full table-fixed text-sm transition-opacity ${busy ? 'opacity-60' : ''}`}>
            <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400">
              <tr>{COLUMNS.map(({ key, label }) => (
                <th key={key} scope="col" aria-sort={view.sort === key ? view.order === 'asc' ? 'ascending' : 'descending' : 'none'} className={`whitespace-nowrap px-3 font-medium first:pl-4 last:pr-4 sm:px-4 ${wideOnly(key) ? 'hidden w-[11%] text-right md:table-cell' : key === 'persentase' ? 'w-32 text-left sm:w-[23%]' : 'text-left'}`}>
                  <button type="button" onClick={() => sortBy(key)} className="inline-flex min-h-11 items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">{label}<span aria-hidden="true" className={view.sort === key ? 'text-primary-600 dark:text-primary-300' : 'text-slate-300 dark:text-slate-600'}>{view.sort === key ? view.order === 'asc' ? '↑' : '↓' : '↕'}</span></button>
                </th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {rows.map(rank => (
                <tr key={rank.kode} onClick={() => onSelect(rank)} className="group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                  {COLUMNS.map(({ key }) => (
                    <td key={key} title={key === 'persentase' ? note : undefined} className={`px-3 py-2.5 first:pl-4 last:pr-4 sm:px-4 ${wideOnly(key) ? 'hidden text-right tabular-nums text-slate-600 md:table-cell dark:text-slate-300' : ''}`}>
                      {key === 'nama' ? (
                        <button type="button" aria-haspopup="dialog" onClick={event => { event.stopPropagation(); onSelect(rank); }} className="block min-h-11 w-full break-words text-left font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary-500 group-hover:text-primary-600 md:min-h-0 dark:text-slate-200 dark:group-hover:text-primary-300">
                          {rank.nama}
                          <span className="mt-1 block text-xs font-normal text-slate-500 md:hidden dark:text-slate-400">{num(rank.hadir)} masuk · {num(rank.belum)} belum · {num(rank.izin)} izin</span>
                        </button>
                      ) : key !== 'persentase' ? num(rank[key])
                        : rank.persentase === null ? <span className="text-slate-400">Tanpa jadwal</span>
                        : <span className="flex items-center gap-2"><span aria-hidden="true" className="viz-track block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full"><span className="viz-fill block h-full rounded-full" style={{ width: `${clampPercent(rank.persentase)}%` }} /></span><span className="w-12 shrink-0 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">{num(rank.persentase)}%</span></span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm sm:px-5 dark:border-slate-700">
            <span aria-live="polite" className="text-xs text-slate-500 max-sm:w-full max-sm:text-center dark:text-slate-400">{busy ? 'Memuat…' : `Menampilkan ${num((view.page - 1) * PAGE_SIZE + 1)}–${num(Math.min(view.page * PAGE_SIZE, total))} dari ${num(total)} OPD`}</span>
            <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
              <button type="button" disabled={view.page <= 1 || busy} onClick={() => go({ page: view.page - 1 })} className={PAGER}>Sebelumnya</button>
              <span className="px-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">Halaman {view.page} / {last}</span>
              <button type="button" disabled={view.page >= last || busy} onClick={() => go({ page: view.page + 1 })} className={PAGER}>Berikutnya</button>
            </div>
          </div>
        </>}
      {note && <details className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5 dark:border-slate-700 dark:text-slate-400"><summary className="cursor-pointer py-1">Dasar perhitungan persentase</summary><p className="mt-2 leading-relaxed">{note}</p></details>}
    </Card>
  );
}
