import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi, lookupRows, readRow, unwrap } from '../lib/api';
import AdminPage from '../components/AdminPage';
import { PreviewModal, type PreviewTarget } from '../components/Attachment';
import Icon from '../components/Icon';
import { Autocomplete, DateInput, Select, TextInput, type Choice } from '../components/inputs';
import PegawaiPicker from '../components/PegawaiPicker';
import { Button, HeaderButton, Panel } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { BULAN, today } from '../lib/format';
import { useAccess, useScope } from '../lib/session';
import type { Row } from '../types';
import { rowsOf, type Cell, type FilterKey, type ReportDef, type ReportQuery } from './model';
import { printReport } from './print';
import { exportReport } from './reportExcel';

const TH = 'border-r border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200';
const TD = 'border-r border-slate-200 px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:text-slate-200';
const HEAD_ROW = 'border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50';
const ALIGN = { kiri: 'text-left', tengah: 'text-center', kanan: 'whitespace-nowrap text-right tabular-nums' };
const MONTHS: Choice[] = BULAN.map((label, index) => ({ value: String(index + 1), label }));
const LABELS: Record<FilterKey, string> = { kodeInstansi: 'Unit Kerja', idPegawai: 'Pegawai', tanggal1: 'Tanggal Mulai', tanggal2: 'Tanggal Akhir', bulan: 'Bulan', tahun: 'Tahun', status: 'Status Pegawai', jenis: 'Jenis Rekap' };

export default function ReportPage({ def }: { def: ReportDef }) {
  return <AdminPage section="Laporan" title={def.breadcrumb}><ReportView def={def} /></AdminPage>;
}

function ReportView({ def }: { def: ReportDef }) {
  const scope = useScope();
  const access = useAccess(def.path);
  const has = (key: FilterKey) => def.filters.some(filter => filter.key === key);
  // Filter dari alamat halaman (tautan di Dashboard); laporannya langsung ditampilkan.
  const [presets] = useState(() => { const params = new URLSearchParams(window.location.search); return Object.fromEntries(def.filters.flatMap(({ key }) => params.get(key) ? [[key, params.get(key)]] : [])) as Partial<ReportQuery>; });
  const [query, setQuery] = useState<ReportQuery>(() => ({
    kodeInstansi: '', idPegawai: '', tanggal1: today(), tanggal2: today(), tahun: today().slice(0, 4), bulan: String(Number(today().slice(5, 7))),
    status: def.filters.find(filter => filter.key === 'status')?.options?.[0].value || '',
    jenis: def.filters.find(filter => filter.key === 'jenis')?.options?.[0].value || '',
    ...presets,
    ...(scope.isPegawai ? { idPegawai: scope.idPegawai } : {}),
  }));
  const [instansi, setInstansi] = useState<Choice[]>([]);
  const [person, setPerson] = useState<Row | null>(null);
  const [data, setData] = useState<Row | null>(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState<'' | 'load' | 'print' | 'excel'>('');
  const [photo, setPhoto] = useState<PreviewTarget | null>(null);
  const needsInstansi = has('kodeInstansi');
  const needsPerson = has('idPegawai');

  const change = (patch: Partial<ReportQuery>) => { setQuery(current => ({ ...current, ...patch })); setData(null); setSearched(false); };

  useEffect(() => {
    if (needsInstansi) lookupRows('/instansi').then(rows => setInstansi(rows.map(row => ({ value: String(row.kode), label: String(row.nama ?? row.kode) }))), toastError);
  }, [needsInstansi]);
  useEffect(() => {
    if (needsInstansi && scope.locked) setQuery(current => ({ ...current, kodeInstansi: scope.kodeInstansi }));
    if (!needsPerson || !scope.idPegawai) return;
    setQuery(current => ({ ...current, idPegawai: scope.idPegawai }));
    readRow(`/pegawai/${scope.idPegawai}`).then(setPerson, () => undefined);
  }, [needsInstansi, needsPerson, scope]);

  const reversed = has('tanggal1') && !!query.tanggal1 && !!query.tanggal2 && query.tanggal2 < query.tanggal1;
  const yearProblem = has('tahun') && !(Number(query.tahun) >= 2000 && Number(query.tahun) <= 2100);
  const complete = def.filters.every(filter => !!query[filter.key]);
  const problem = reversed ? 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai' : yearProblem ? 'Tahun harus di antara 2000 dan 2100' : '';

  const load = async () => {
    if (!complete) return toast(`Pilih ${def.needs} terlebih dahulu`, 'error');
    if (problem) return toast(problem, 'error');
    setBusy('load');
    try {
      const params = Object.fromEntries(def.filters.map(({ key }) => [key, query[key]]));
      const loaded = unwrap(await adminApi({ path: def.endpoint, params, timeoutMs: def.timeoutMs || 120_000 }));
      setData({ ...params, ...loaded, periode: { ...params, ...(loaded.periode as Row | undefined) }, status: loaded.status || query.status });
    } catch (error) {
      setData(null);
      toastError(error);
    } finally {
      setSearched(true);
      setBusy('');
    }
  };
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !Object.keys(presets).length) return;
    opened.current = true;
    if (presets.idPegawai && !scope.isPegawai) readRow(`/pegawai/${encodeURIComponent(presets.idPegawai)}`).then(setPerson, toastError);
    if (complete && !problem) void load();
    // Hanya sekali saat halaman dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const run = async (kind: 'print' | 'excel', action: (def: ReportDef, data: Row) => Promise<void>) => {
    if (!data) return;
    setBusy(kind);
    try { await action(def, data); } catch (error) { toastError(error, kind === 'print' ? 'Cetak PDF gagal' : 'Export Excel gagal'); } finally { setBusy(''); }
  };

  const items = rowsOf(data);
  const filled = !!data && items.length > 0;
  const table = useMemo(() => data && filled ? def.table(data) : def.emptyTable, [data, def, filled]);
  const columnCount = table.widths.length + (def.photo ? 1 : 0);
  const note = def.note?.(query, filled ? data : null);
  const badge = filled ? def.badge?.(data) : null;
  const sections = filled ? def.sections?.(data) || [] : [];

  return (
    <Panel title={def.title} padding="p-4 sm:p-6" tools={<HeaderButton icon="refresh" label="Muat Ulang" disabled={!complete || busy === 'load'} onClick={() => void load()} />}>
      <form onSubmit={event => { event.preventDefault(); void load(); }} className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className={`grid w-full flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto lg:grid-cols-12 ${def.gridClass || 'lg:max-w-5xl'}`}>
          {def.filters.map(({ key, className, options }) => (
            <div key={key} className={className}>
              {key === 'kodeInstansi' ? <Autocomplete value={query.kodeInstansi} options={instansi} placeholder="Pilih Instansi" disabled={scope.locked} clearable={!scope.locked} onChange={value => change({ kodeInstansi: value })} />
                : key === 'idPegawai' ? <PegawaiPicker value={person} own={scope.isPegawai} onChange={row => { setPerson(row); change({ idPegawai: row ? String(row.id) : '' }); }} />
                : key === 'tanggal1' ? <DateInput value={query.tanggal1} max={query.tanggal2} onChange={value => change({ tanggal1: value })} />
                : key === 'tanggal2' ? <DateInput value={query.tanggal2} min={query.tanggal1} onChange={value => change({ tanggal2: value })} />
                : key === 'tahun' ? <TextInput type="number" min={2000} max={2100} aria-label="Tahun" placeholder="Tahun" value={query.tahun} onChange={value => change({ tahun: value })} />
                : <Select value={query[key]} options={options || MONTHS} clearable={false} placeholder={LABELS[key]} onChange={value => change({ [key]: value })} />}
            </div>
          ))}
        </div>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <Button type="submit" icon="chart-box-outline" loading={busy === 'load'} disabled={!complete || !!problem} className="h-[42px] flex-1 sm:flex-none">Tampilkan</Button>
          {access.pdf && <SquareButton color="danger" icon="file-pdf-box" label="Cetak PDF" loading={busy === 'print'} disabled={!filled || !!busy} onClick={() => void run('print', printReport)} />}
          {access.excel && <SquareButton color="success" icon="file-excel-box" label="Export Excel" loading={busy === 'excel'} disabled={!filled || !!busy} onClick={() => void run('excel', exportReport)} />}
        </div>
      </form>
      {problem ? <p className="mb-4 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400"><Icon name="alert-circle-outline" size="sm" /> {problem}</p>
        : note && <p className="mb-4 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400"><Icon name={note.icon} size="sm" /> {note.text}</p>}
      {filled && (
        <div className="mb-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-3 bg-primary-50 px-4 py-3 dark:bg-primary-950/30">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary-600 shadow-sm dark:bg-slate-800 dark:text-primary-400"><Icon name={def.icon} size="lg" /></span>
            <div className="min-w-0 flex-1"><p className="text-xs font-medium uppercase tracking-wide text-primary-600 dark:text-primary-400">Periode</p><p className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">{def.period(data)}</p></div>
            {badge && <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${badge.tone === 'warning' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'}`}><Icon name={badge.icon} size="sm" /> {badge.label}</span>}
          </div>
          <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 bg-white px-4 py-4 text-sm dark:bg-slate-800 ${def.identity ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
            {def.facts(data).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 break-words font-medium text-slate-800 dark:text-slate-200">{value || '-'}</dd></div>)}
          </dl>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-max border-collapse" aria-busy={busy === 'load'}>
          <thead>{table.head.map((cells, index) => (
            <tr key={index} className={HEAD_ROW}>
              {cells.map((cell, position) => <th key={position} colSpan={cell.colSpan} rowSpan={cell.rowSpan} className={cell.screen || TH}>{cell.text}</th>)}
              {def.photo && index === 0 && <th rowSpan={table.head.length} className={TH}>{def.photo.title}</th>}
            </tr>
          ))}</thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-800">
            {busy === 'load' ? Array.from({ length: 6 }, (_, index) => <tr key={index}>{Array.from({ length: Math.min(columnCount, 20) }, (_, cell) => <td key={cell} className="px-3 py-2"><div className="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" /></td>)}</tr>)
              : !filled ? <tr><td colSpan={columnCount} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"><span className="jtl-pin flex items-center justify-center gap-2"><Icon name={searched ? 'database-off' : 'filter-outline'} size="2xl" className="opacity-50" /> {searched ? 'Tidak ada data' : `Pilih ${def.needs}, lalu tekan Tampilkan.`}</span></td></tr>
              : <>
                {table.body.map((cells, index) => (
                  <tr key={index} className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    {cells.map((cell, position) => <BodyCell key={position} cell={cell} className={def.screenCell} />)}
                    {def.photo && <td className={`${TD} text-center`}>{items[index][def.photo.key]
                      ? <button type="button" onClick={() => setPhoto({ value: items[index][def.photo!.key], title: def.photo!.caption(items[index]) })} className="inline-flex items-center gap-1 rounded-lg border border-primary-200 px-2 py-1 text-xs font-medium text-primary-600 transition-colors hover:bg-primary-50 dark:border-primary-900 dark:text-primary-300 dark:hover:bg-primary-950/40"><Icon name="image-outline" /> Lihat</button>
                      : '-'}</td>}
                  </tr>
                ))}
                {table.foot.map((cells, index) => <tr key={`foot-${index}`} className="bg-slate-50 font-semibold dark:bg-slate-700/40">{cells.map((cell, position) => <BodyCell key={position} cell={cell} />)}</tr>)}
              </>}
          </tbody>
        </table>
      </div>
      {filled && def.legend && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-600 dark:text-slate-300">Keterangan</span>{def.legend.map(item => <span key={item.label} className="flex items-center gap-1.5"><span className={`inline-flex h-5 min-w-8 items-center justify-center rounded border border-slate-200 px-1 text-[10px] dark:border-slate-600 ${item.className}`}>{item.sample}</span> {item.label}</span>)}</div>
      )}
      {sections.length > 0 && (
        <div className="mt-6 grid gap-6 text-sm text-slate-700 dark:text-slate-300 md:grid-cols-2">
          {sections.map(section => (
            <div key={section.title} className={section.wide ? 'md:col-span-2' : ''}>
              <p className="mb-2 font-semibold text-slate-900 dark:text-white">{section.title}</p>
              {section.items.every(([code]) => code.length > 5)
                ? <div className="grid grid-cols-[max-content_auto] gap-x-2">{section.items.map(([code, value]) => <div key={code} className="contents"><span>{code}</span><span>: {value}</span></div>)}</div>
                : <div className={`grid grid-cols-1 gap-x-6 sm:grid-cols-2 ${section.wide ? 'lg:grid-cols-4' : ''}`}>{section.items.map(([code, value, wide]) => <div key={code} className={`flex gap-2 ${wide ? 'sm:col-span-2' : ''}`}><span className="w-10 shrink-0 font-semibold">{code}</span><span>: {value}</span></div>)}</div>}
            </div>
          ))}
        </div>
      )}
      {filled && def.footnote && <p className="mt-4 text-xs italic text-slate-500 dark:text-slate-400">{def.footnote}</p>}
      <PreviewModal target={photo} onClose={() => setPhoto(null)} />
    </Panel>
  );
}

function BodyCell({ cell, className = TD }: { cell: Cell; className?: string }) {
  return <td colSpan={cell.colSpan} rowSpan={cell.rowSpan} title={cell.screen?.includes('truncate') ? cell.text : undefined} className={cell.screen || `${className} ${ALIGN[cell.align || 'kiri']}`}>{cell.text}{cell.mark && <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">{cell.mark}</span>}</td>;
}

function SquareButton({ label, ...rest }: { label: string; icon: 'file-pdf-box' | 'file-excel-box'; color: 'danger' | 'success'; loading: boolean; disabled: boolean; onClick: () => void }) {
  return <Button {...rest} variant="outline" title={label} aria-label={label} className="h-[42px] w-[42px] shrink-0 !px-0" />;
}
