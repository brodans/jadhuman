import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBackButton } from '../../hooks/useBackButton';
import { adminApi, listRows, pagingParams } from '../lib/api';
import { base64ToBlob, downloadBlob, exportSheet } from '../lib/excel';
import { confirmAction, confirmDelete, promptValue, toast, toastError } from '../lib/feedback';
import { cellText, chipTexts, fillPath, fillPayload, fillTemplate, formatDate, isEmpty, matches, statusClass, today } from '../lib/format';
import { isPdfValue } from '../lib/lampiran';
import { clearDependents, isInstansiKey, optionChoices, rowChoices, useLookupRows } from '../lib/lookups';
import { useAccess, useScope } from '../lib/session';
import type { Column, Filter, PageDef, Row, RowAction, ToolbarAction } from '../types';
import AdminPage from './AdminPage';
import { PreviewModal, type PreviewTarget } from './Attachment';
import DetailModal from './DetailModal';
import FieldInput from './FieldInput';
import Icon from './Icon';
import { ServerImportModal, SheetImportModal } from './ImportModals';
import { Autocomplete, DateInput, Select, SimpleSelect, TextInput } from './inputs';
import MapModal from './MapModal';
import RecordModal from './RecordModal';
import TabbedForm from './TabbedForm';
import { ActionButton, Button, EmptyRow, HeaderButton, LoadingText, Modal, Panel, SkeletonRows, TableFooter, tdClass, thClass, useSlow } from './ui';

const SPANS: Record<number, string> = { 1: 'lg:col-span-1', 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4' };
const EXPORT_SIZE = 100_000;
const stamp = () => today();

/** Halaman daftar Fitur Admin yang digerakkan definisinya (lihat definitions.ts). */
export default function DataPage({ def, embedded }: { def: PageDef; embedded?: boolean }) {
  const page = <DataView def={def} />;
  return embedded ? page : <AdminPage section={def.section} title={def.title}>{page}</AdminPage>;
}

type View = { name: 'form'; id: string | null } | { name: 'link'; key: string } | null;

/** Isian awal dari alamat halaman, misalnya saat dibuka lewat tautan di Dashboard. */
function presetsOf(def: PageDef) {
  const params = new URLSearchParams(window.location.search);
  const filters: Row = {};
  for (const { key } of def.filters || []) if (params.has(key)) filters[key] = params.get(key);
  return {
    filters,
    start: params.get(def.dateFilterKeys?.start || 'startDate'),
    end: params.get(def.dateFilterKeys?.end || 'endDate'),
    keyword: params.get(def.searchKey || 'q') || '',
    detail: def.rowDetail ? params.get('detail') : null,
    form: params.has('form') && (def.FormView || def.tabs) ? { name: 'form' as const, id: params.get('id') } : null,
  };
}

function DataView({ def }: { def: PageDef }) {
  const [presets] = useState(() => presetsOf(def));
  const scope = useScope();
  const access = useAccess(def.path);
  const idKey = def.idKey || 'id';
  const report = def.kind === 'report';
  const inModal = report || !!def.filtersInModal;

  const filters = useMemo(() => (def.filters || []).filter(filter => !filter.requiresAllInstansi || scope.allInstansi), [def, scope.allInstansi]);
  const lockedValues = useMemo(() => {
    const locked: Row = {};
    for (const filter of filters) {
      if (scope.locked && isInstansiKey(filter.key, filter.lookup)) locked[filter.key] = scope.kodeInstansi;
      else if (def.lockFilterToPegawaiUnor === filter.key && scope.isPegawai && scope.kodeUnor) locked[filter.key] = scope.kodeUnor;
    }
    return locked;
  }, [def, filters, scope]);
  const initialFilters = useCallback((): Row => ({ ...Object.fromEntries(filters.map(filter => [filter.key, filter.default ?? (filter.key === 'tahun' ? Number(today().slice(0, 4)) : '')])), ...lockedValues }), [filters, lockedValues]);
  const initialDates = () => def.dateFilters ? { start: today(), end: today() } : { start: '', end: '' };

  const [chosen, setChosen] = useState<Row>(() => ({ ...initialFilters(), ...presets.filters }));
  const values = useMemo(() => ({ ...chosen, ...lockedValues }), [chosen, lockedValues]);
  const [dates, setDates] = useState(() => { const dates = initialDates(); return def.dateFilters ? { start: presets.start || dates.start, end: presets.end || dates.end } : dates; });
  const [text, setText] = useState(presets.keyword);
  const [keyword, setKeyword] = useState(presets.keyword);
  const [paging, setPaging] = useState({ page: 1, pageSize: 10 });
  const [sort, setSort] = useState({ by: def.defaultSort || 'createdAt', type: 'desc' });
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<{ items: Row[]; total: number; summary: Row }>({ items: [], total: 0, summary: {} });
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [view, setView] = useState<View>(presets.form);
  const [record, setRecord] = useState<{ row: Row | null } | null>(null);
  const [detail, setDetail] = useState<Row | null>(presets.detail ? { [idKey]: presets.detail } : null);
  const [mapRow, setMapRow] = useState<Row | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [importing, setImporting] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [working, setWorking] = useState('');
  const [badges, setBadges] = useState<Record<string, number>>({});

  const { rows: lookupRowsByKey, loading: lookupLoading } = useLookupRows(filters, values, scope, true);
  const refresh = useCallback(() => setVersion(current => current + 1), []);
  const reset = (next: () => void) => { next(); setPaging(current => ({ ...current, page: 1 })); };
  const patchFilters = (patch: Row) => reset(() => setChosen(current => Object.keys(patch).reduce((next, key) => clearDependents(filters, next, key), { ...current, ...patch })));

  const pending = (def.requireFilterKeys || []).filter(key => isEmpty(values[key]) && !(scope.isPegawai && def.requireFilterKeysExceptPegawai?.includes(key)));
  const blocked = pending.length > 0;
  const pendingLabel = pending.map(key => filters.find(filter => filter.key === key)?.label || key).join(', ');

  const listPath = def.listEndpoint || def.endpoint;
  const buildParams = (all: boolean): Row => ({
    q: keyword, keyword,
    ...(all ? pagingParams(1, EXPORT_SIZE) : pagingParams(paging.page, paging.pageSize)),
    sortBy: sort.by, sortType: sort.type,
    [def.dateFilterKeys?.start || 'startDate']: dates.start || undefined,
    [def.dateFilterKeys?.end || 'endDate']: dates.end || undefined,
    ...(def.searchKey ? { [def.searchKey]: keyword || undefined } : {}),
    ...(scope.locked ? { kodeInstansi: scope.kodeInstansi } : {}),
    ...Object.fromEntries(filters.map(filter => [filter.key, isEmpty(values[filter.key]) ? undefined : values[filter.key]])),
  });
  const paramText = JSON.stringify(buildParams(false));

  useEffect(() => {
    if (blocked) { setData({ items: [], total: 0, summary: {} }); setFailure(''); setLoading(false); return; }
    let active = true;
    setLoading(true);
    listRows(listPath, JSON.parse(paramText) as Row).then(result => {
      if (!active) return;
      setFailure('');
      if (!result.items.length && result.total > 0 && paging.page > 1) setPaging(current => ({ ...current, page: Math.max(1, Math.ceil(result.total / current.pageSize)) }));
      setData(result);
    }, error => {
      if (!active) return;
      setData({ items: [], total: 0, summary: {} });
      setFailure(error instanceof Error ? error.message : 'Gagal memuat data. Silakan coba lagi.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // paging.page sudah tercakup dalam paramText.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listPath, paramText, blocked, version]);

  const links = (def.toolbarLinks || []).filter(link => access.can(link.permission));
  const linkKeys = links.map(link => link.key).join();
  useEffect(() => {
    let active = true;
    for (const link of def.toolbarLinks || []) {
      const { badge } = link;
      if (badge && linkKeys.split(',').includes(link.key)) adminApi({ path: badge.endpoint }).then(response => {
        const box = (response as { data?: Row }).data || response as Row;
        if (active) setBadges(current => ({ ...current, [link.key]: Number(box[badge.key]) || 0 }));
      }, () => undefined);
    }
    return () => { active = false; };
  }, [def, linkKeys, version]);

  const slow = useSlow(loading);
  const columns = def.columns.filter(column => (!column.requiresAllInstansi || scope.allInstansi) && (!column.hiddenWhenAllInstansi || !scope.allInstansi));
  const may = (permission: 'CREATE' | 'UPDATE' | 'DELETE') => access.can(permission) && (scope.allInstansi || !def.allInstansiActions?.includes(permission));
  const canCreate = may('CREATE');
  const canUpdate = !!def.update && may('UPDATE');
  const canDelete = !!def.remove && may('DELETE');
  const canMap = !!def.rowMap && (!def.rowMap.requiresAllInstansi || scope.allInstansi);
  const canImport = canCreate && !!(def.importConfig || def.sheetImport);
  const writable = (row: Row) => !def.rowWriteRequiresOwnInstansi || !scope.locked || String(row.kodeInstansi ?? '') === scope.kodeInstansi;
  const canRun = (action: Pick<RowAction, 'permission' | 'requiresAllInstansi' | 'requiresEselon'>) => access.can(action.permission) && (!action.requiresAllInstansi || scope.allInstansi) && (!action.requiresEselon || scope.hasEselon);
  const rowActions = (row: Row, trailing: boolean) => (def.rowActions || []).filter(action => !!action.trailing === trailing && canRun(action) && matches(action.visibleWhen, row));
  const hasActions = canMap || canUpdate || canDelete || (def.rowActions || []).some(canRun);
  const toolbarActions = (def.toolbarActions || []).filter(action => canRun(action) && matches(action.visibleWhen, values) && (!action.visibleWhenEmpty || (!loading && !failure && !data.items.length)));

  const execute = async (action: RowAction | ToolbarAction, row: Row): Promise<boolean> => {
    if (!await confirmAction(fillTemplate(action.confirm, row))) return false;
    let input = '';
    if ('prompt' in action && action.prompt) {
      const answer = await promptValue(fillTemplate(action.prompt.label, row), action.prompt);
      if (answer === null) return false;
      input = answer;
    }
    try {
      await adminApi({ path: fillPath(action.endpoint, row), method: action.method, payload: fillPayload('payload' in action ? action.payload : undefined, row, input) });
      toast(action.success);
      refresh();
      return true;
    } catch (error) { toastError(error); return false; }
  };
  const runToolbar = (action: ToolbarAction) => {
    const missing = (action.requiresFilterKeys || []).filter(key => isEmpty(values[key]));
    if (missing.length) return toast(`Pilih ${missing.map(key => filters.find(filter => filter.key === key)?.label || key).join(', ')} terlebih dahulu`, 'warning');
    void execute(action, values);
  };
  const removeRow = async (row: Row) => {
    if (!await confirmDelete(String(row.name || row.code || ''))) return;
    const id = String(row[idKey]);
    setWorking(id);
    try {
      await adminApi({ path: `${def.endpoint}/${encodeURIComponent(id)}`, method: 'DELETE' });
      toast('Data Berhasil Dihapus');
      refresh();
    } catch (error) { toastError(error); } finally { setWorking(''); }
  };
  const openForm = (row: Row | null) => {
    if (def.FormView || def.tabs) setView({ name: 'form', id: row ? String(row[idKey]) : null });
    else setRecord({ row });
  };
  const exportExcel = async () => {
    if (blocked) return toast(`Pilih ${pendingLabel} terlebih dahulu`, 'warning');
    setWorking('excel');
    const filename = `Data_${def.title.replace(/[^\w]+/g, '_')}_${stamp()}`;
    try {
      if (def.serverExcelExport) {
        const file = await adminApi({ path: def.serverExcelExport, params: buildParams(true), timeoutMs: 180_000 }) as { base64?: string; contentType?: string };
        if (!file.base64) throw new Error('Server tidak mengirim berkas Excel.');
        return downloadBlob(base64ToBlob(file.base64, file.contentType), `${filename}.xlsx`);
      }
      const { items, total } = await listRows(listPath, buildParams(true), 180_000);
      if (!items.length) return toast('Tidak ada data untuk diekspor', 'warning');
      if (total > items.length) toast(`Hanya ${items.length} dari ${total} data yang terekspor`, 'warning');
      const exported = def.exportColumns || columns;
      const period = dates.start || dates.end ? [`Periode: ${formatDate(dates.start) || '-'} s/d ${formatDate(dates.end) || '-'}`] : [];
      await exportSheet({
        filename, sheetName: def.title, heading: [def.title.toUpperCase(), ...period],
        columns: [{ header: 'No', width: 6, align: 'center' }, ...exported.map(column => ({ header: column.title, width: column.numeric || column.currency ? 16 : 24, align: column.numeric || column.currency ? 'right' as const : 'left' as const, numFmt: column.currency ? '#,##0.##' : undefined }))],
        rows: items.map((row, index) => [index + 1, ...exported.map(column => {
          const value = row[column.key];
          return (column.numeric || column.currency) && !column.options && !isEmpty(value) && Number.isFinite(Number(value)) ? Number(value) : cellText(column, row);
        })]),
      });
    } catch (error) { toastError(error, 'Export gagal'); } finally { setWorking(''); }
  };
  const openPreview = (row: Row, column: Column) => {
    if (def.rowDetail?.variant === 'evidence' && column.key === 'lampiran') return setDetail(row);
    setPreview({ value: row[column.key], external: column.externalImage, title: [row.namaPegawai ?? row.nama, formatDate(row.tanggal ?? row.tglMulai, !row.jam), row.jam].filter(Boolean).join(' · ') || column.title });
  };
  const resetAll = () => { setText(''); setKeyword(''); setDates(initialDates()); setChosen(initialFilters()); setPaging(current => ({ ...current, page: 1 })); refresh(); };
  const submitSearch = () => { setKeyword(text.trim()); setPaging(current => ({ ...current, page: 1 })); refresh(); };

  const back = () => { setView(null); refresh(); };
  useBackButton(() => { back(); return true; }, !!view);
  if (view?.name === 'form') {
    return <Suspense fallback={<LoadingText />}>{def.FormView ? <def.FormView id={view.id} onBack={back} /> : <TabbedForm def={def} id={view.id} onBack={back} />}</Suspense>;
  }
  const link = view?.name === 'link' && links.find(item => item.key === view.key);
  if (link) return <Suspense fallback={<LoadingText />}><link.View onBack={back} /></Suspense>;

  const inline = inModal ? [] : filters.filter(filter => !filter.advanced);
  const advanced = inModal ? filters : filters.filter(filter => filter.advanced);
  const hasFilterModal = advanced.length > 0 || (inModal && !!def.dateFilters);
  const chips = advanced.filter(filter => !isEmpty(values[filter.key]));
  const activeCount = (def.dateFilters ? Number(!!dates.start) + Number(!!dates.end) : 0) + filters.filter(filter => !isEmpty(values[filter.key])).length;
  const span = columns.length + (def.hideRowNumber ? 0 : 1) + (hasActions ? 1 : 0);
  const align = (column: Column) => column.numeric || column.currency ? 'text-right' : column.key === 'isActive' || column.key === 'status' ? 'text-center' : 'text-left';
  const sortColumns = columns.filter(column => column.key !== 'isActive' && column.key !== 'status' && !column.image);
  /** Kolom yang menjadi judul kartu di ponsel. */
  const cardTitle = (columns.find(column => /^(nama|namaPegawai|name|label|fullname)$/.test(column.key)) ?? columns[0])?.key;
  const prefill = Object.fromEntries(filters.filter(filter => !isEmpty(values[filter.key]) && def.fields?.some(field => field.key === filter.key)).map(filter => [filter.key, values[filter.key]]));

  return (
    <>
      <Panel title={`Data ${def.title}`} tools={<>
        {toolbarActions.map(action => <button key={action.key} type="button" onClick={() => runToolbar(action)} className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/40 px-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"><Icon name={action.icon} />{action.label}</button>)}
        {links.map(item => {
          const count = badges[item.key] || 0;
          return <HeaderButton key={item.key} icon={item.icon} label={count && item.badge ? `${item.label} · ${item.badge.title.replace('{v}', count.toLocaleString('id-ID'))}` : item.label} onClick={() => setView({ name: 'link', key: item.key })}>{count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-0.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-primary-500 bg-amber-400 px-1.5 text-[11px] font-bold text-slate-900">{count > 99 ? '99+' : count}</span>}</HeaderButton>;
        })}
        {def.exportable && access.excel && <HeaderButton icon={working === 'excel' ? 'loading' : 'file-excel'} label="Export Excel" disabled={working === 'excel'} onClick={() => void exportExcel()} />}
        {hasFilterModal && <HeaderButton icon="filter" label="Filter Data" onClick={() => setFiltering(true)}>{activeCount > 0 && <span className="absolute -right-1.5 -top-0.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-primary-500 bg-red-500 px-1.5 text-[11px] font-bold text-white">{activeCount}</span>}</HeaderButton>}
        {canImport && <HeaderButton icon="microsoft-excel" label="Import Excel" onClick={() => setImporting(true)} />}
        <HeaderButton icon="refresh" label="Muat Ulang" onClick={resetAll} />
      </>}>
        <form onSubmit={event => { event.preventDefault(); submitSearch(); }} className="mb-5 grid auto-rows-max grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-12">
          {def.dateFilters && !report && <>
            <div className="lg:col-span-2"><DateInput value={dates.start} onChange={start => reset(() => setDates(current => ({ start, end: current.end && current.end < start ? start : current.end })))} /></div>
            <div className="lg:col-span-2"><DateInput value={dates.end} onChange={end => reset(() => setDates(current => ({ start: end && end < current.start ? end : current.start, end })))} /></div>
          </>}
          {inline.map(filter => <div key={filter.key} className={`${SPANS[filter.colSpan || 2]} ${filter.maxWidth || ''}`}><FilterControl filter={filter} outline={def.filterVariant === 'outline'} value={values[filter.key]} rows={lookupRowsByKey[filter.key]} loading={lookupLoading[filter.key]} disabled={filter.key in lockedValues || (!!filter.lookup?.dependsOn && isEmpty(values[filter.lookup.dependsOn]))} onChange={value => patchFilters({ [filter.key]: value })} /></div>)}
          <div className="sm:col-span-2 lg:col-span-4 lg:col-start-9">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><TextInput type="search" enterKeyHint="search" aria-label="Cari" variant={def.filterVariant || 'filled'} label={def.filterVariant ? 'Cari' : undefined} placeholder="Cari (Tekan Enter)" value={text} onChange={value => { setText(value); if (!value && keyword) reset(() => setKeyword('')); }}
                suffix={<button type="submit" aria-label="Cari" className="hover:text-primary-600"><Icon name="magnify" size="lg" /></button>} /></div>
              {def.create && canCreate && <button type="button" title="Tambah" aria-label={`Tambah ${def.baseTitle || def.title}`} onClick={() => openForm(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 transition-colors hover:bg-primary-50 dark:hover:bg-primary-950/40"><Icon name="plus-circle-outline" size={28} /></button>}
            </div>
          </div>
        </form>
        {chips.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-400">Filter aktif:</span>
            {chips.map(filter => <span key={filter.key} className="inline-flex items-center gap-1.5 rounded-lg border border-primary-500 px-3 py-1.5 text-sm text-primary-600 dark:text-primary-300"><strong>{filter.label}:</strong> {filterText(filter, values[filter.key], lookupRowsByKey[filter.key])}{filter.key in lockedValues ? <Icon name="lock-outline" size="sm" className="ml-1 opacity-70" /> : <button type="button" aria-label={`Hapus ${filter.label}`} onClick={() => patchFilters({ [filter.key]: filter.default ?? '' })} className="ml-1 rounded p-0.5 hover:bg-primary-50 dark:hover:bg-primary-950/50"><Icon name="close" size="sm" /></button>}</span>)}
          </div>
        )}
        {data.items.length > 1 && sortColumns.length > 0 && (
          <div className="mb-3 flex gap-2 sm:hidden">
            <div className="min-w-0 flex-1">
              <SimpleSelect
                ariaLabel="Urutkan menurut"
                value={sort.by}
                options={[
                  ...(!sortColumns.some(column => column.key === sort.by) ? [{ value: sort.by, label: 'Urutan bawaan' }] : []),
                  ...sortColumns.map(column => ({ value: column.key, label: `Urutkan: ${column.title}` })),
                ]}
                onChange={value => reset(() => setSort({ by: value, type: sort.type }))}
              />
            </div>
            <button type="button" onClick={() => reset(() => setSort({ by: sort.by, type: sort.type === 'asc' ? 'desc' : 'asc' }))} className="flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"><Icon name={sort.type === 'asc' ? 'chevron-up' : 'chevron-down'} />{sort.type === 'asc' ? 'Naik' : 'Turun'}</button>
          </div>
        )}
        <div className="jtl-cards overflow-x-auto border border-slate-200 dark:border-slate-700">
          <table className="w-full" aria-busy={loading}>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
                {!def.hideRowNumber && <th className={`${thClass} w-16 text-center`}>No.</th>}
                {columns.map(column => {
                  const sortable = sortColumns.includes(column);
                  const active = sort.by === column.key;
                  return (
                    <th key={column.key} className={`${thClass} ${align(column)}`} aria-sort={active ? sort.type === 'asc' ? 'ascending' : 'descending' : undefined}>
                      {sortable ? <button type="button" onClick={() => reset(() => setSort({ by: column.key, type: active && sort.type === 'asc' ? 'desc' : 'asc' }))} className={`flex items-center gap-1 text-left font-semibold hover:text-primary-600 ${column.numeric || column.currency ? 'ml-auto' : ''}`}>{column.title} <Icon name={active ? sort.type === 'asc' ? 'chevron-up' : 'chevron-down' : 'unfold-more-horizontal'} className="opacity-70" /></button> : column.title}
                    </th>
                  );
                })}
                {hasActions && <th className={`${thClass} right-0 z-10 w-px md:sticky whitespace-nowrap bg-slate-50 px-3 text-center dark:bg-slate-800`}>Aksi</th>}
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-200 bg-white transition-opacity dark:divide-slate-700 dark:bg-slate-800 ${loading && data.items.length ? 'opacity-60' : ''}`}>
              {slow && !data.items.length ? <SkeletonRows columns={span} />
                : blocked ? <EmptyRow colSpan={span} icon="filter-outline">Pilih {pendingLabel} terlebih dahulu</EmptyRow>
                : failure ? <EmptyRow colSpan={span} icon="alert-circle-outline">{failure}<button type="button" onClick={refresh} className="ml-1 font-semibold text-primary-600 hover:underline">Coba lagi</button></EmptyRow>
                : loading && !data.items.length ? <SkeletonRows columns={span} rows={1} />
                : !data.items.length ? <EmptyRow colSpan={span} />
                : data.items.map((row, index) => (
                  <tr key={String(row[idKey] ?? `${paging.page}-${index}`)} className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    {!def.hideRowNumber && <td data-card="hide" className={`${tdClass} text-center text-slate-700 dark:text-slate-300`}>{(paging.page - 1) * paging.pageSize + index + 1}.</td>}
                    {columns.map(column => <td key={column.key} data-label={column.title} data-card={column.key === cardTitle ? 'title' : undefined} onClick={() => { if (def.rowDetail) setDetail(row); }} className={`${tdClass} ${def.rowDetail ? 'cursor-pointer' : ''} ${column.image ? 'text-center' : align(column)}`}><Cell column={column} row={row} evidence={def.rowDetail?.variant === 'evidence'} onPreview={() => openPreview(row, column)} /></td>)}
                    {hasActions && (
                      <td data-card="actions" className="right-0 w-px md:sticky whitespace-nowrap border-r border-slate-200 bg-white px-3 py-3 transition-colors group-hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:group-hover:bg-slate-700">
                        <div className="flex items-center justify-center gap-1.5">
                          {canMap && <ActionButton icon="map-marker-radius-outline" label="Lihat Peta" color="green" onClick={() => setMapRow(row)} />}
                          {rowActions(row, false).map(action => <ActionButton key={action.key} icon={action.icon} label={action.label} color={action.color} onClick={() => void execute(action, row)} />)}
                          {canUpdate && writable(row) && <ActionButton icon="pencil-outline" label="Ubah" onClick={() => openForm(row)} />}
                          {rowActions(row, true).map(action => <ActionButton key={action.key} icon={action.icon} label={action.label} color={action.color} onClick={() => void execute(action, row)} />)}
                          {canDelete && writable(row) && <ActionButton icon="trash-can-outline" label="Hapus" color="red" loading={working === String(row[idKey])} onClick={() => void removeRow(row)} />}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
            {data.items.length > 0 && Object.keys(data.summary).length > 0 && (
              <tfoot><tr className="border-t border-slate-300 bg-slate-100 text-sm font-bold text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                {!def.hideRowNumber && <td data-card="hide" className="border-r border-slate-200 px-4 py-3 dark:border-slate-700" />}
                {columns.map((column, index) => {
                  const total = data.summary[column.key] ?? data.summary[`total${column.key.charAt(0).toUpperCase()}${column.key.slice(1)}`];
                  return <td key={column.key} data-label={column.title} data-card={index === 0 ? 'title' : isEmpty(total) ? 'hide' : undefined} className={`border-r border-slate-200 px-4 py-3 dark:border-slate-700 ${align(column)}`}>{index === 0 ? 'TOTAL' : isEmpty(total) ? '' : cellText(column, { [column.key]: total })}</td>;
                })}
                {hasActions && <td data-card="hide" />}
              </tr></tfoot>
            )}
          </table>
        </div>
        <TableFooter page={paging.page} pageSize={paging.pageSize} total={data.total} onPage={page => setPaging(current => ({ ...current, page }))} onPageSize={pageSize => setPaging({ page: 1, pageSize })} />
      </Panel>

      <PreviewModal target={preview} onClose={() => setPreview(null)} />
      {def.rowMap && <MapModal map={def.rowMap} row={mapRow} filters={values} onClose={() => setMapRow(null)} />}
      {def.rowDetail && <DetailModal detail={def.rowDetail} row={detail} suspended={!!preview} canRun={canRun} onAction={execute} onPreview={(value, title) => setPreview({ value, title })} onClose={() => setDetail(null)} />}
      {filtering && <FilterModal def={def} filters={advanced} withDates={inModal && !!def.dateFilters} dates={dates} values={values} lockedKeys={Object.keys(lockedValues)} initial={() => ({ values: initialFilters(), dates: initialDates() })} onClose={() => setFiltering(false)} onApply={(nextValues, nextDates) => { reset(() => { setChosen(nextValues); setDates(nextDates); }); setFiltering(false); }} />}
      {record && <RecordModal def={def} row={record.row} prefill={prefill} onClose={() => setRecord(null)} onSaved={() => { setRecord(null); refresh(); }} />}
      {importing && def.importConfig && <ServerImportModal title={`Import ${def.title}`} endpoint={def.endpoint} config={def.importConfig} onClose={() => setImporting(false)} onDone={refresh} />}
      {importing && def.sheetImport && <SheetImportModal title={`Import ${def.title}`} config={def.sheetImport} onClose={() => setImporting(false)} onDone={refresh} />}
    </>
  );
}

function filterText(filter: Filter, value: unknown, rows?: Row[]) {
  const choices = filter.lookup ? rowChoices(filter.lookup, rows) : optionChoices(filter.options);
  return choices.find(choice => choice.value === String(value))?.label ?? String(value);
}

function FilterControl({ filter, outline, value, rows, loading, disabled, onChange }: { filter: Filter; outline: boolean; value: unknown; rows?: Row[]; loading?: boolean; disabled: boolean; onChange: (value: string) => void }) {
  const text = isEmpty(value) ? '' : String(value);
  const [draft, setDraft] = useState(text);
  const draftRef = useRef(text);
  useEffect(() => { setDraft(text); draftRef.current = text; }, [text]);
  const label = outline ? filter.label : undefined;
  const variant = outline ? 'outline' : 'filled';
  if (filter.lookup) return <Autocomplete label={label} variant={variant} value={text} options={rowChoices(filter.lookup, rows)} loading={loading} disabled={disabled} placeholder={`Pilih ${filter.label}`} onChange={onChange} />;
  if (filter.type === 'select') return <Select label={label} variant={variant} value={text} options={optionChoices(filter.options)} disabled={disabled} placeholder={`Pilih ${filter.label}`} onChange={onChange} />;
  const commit = () => { if (draftRef.current !== text) onChange(draftRef.current); };
  return <TextInput type="number" aria-label={filter.label} label={label} variant={variant} value={draft} disabled={disabled} placeholder={`Masukkan ${filter.label}`} onChange={next => { setDraft(next); draftRef.current = next; }} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') commit(); }} />;
}

function Cell({ column, row, evidence, onPreview }: { column: Column; row: Row; evidence: boolean; onPreview: () => void }) {
  const value = row[column.key];
  if (column.image) {
    const text = String(value ?? '');
    const present = !!text || row[column.presenceKey || ''] === true;
    const label = evidence ? 'Lihat detail dan lampiran' : `Lihat ${column.title}`;
    return <button type="button" title={label} aria-label={label} disabled={!present} onClick={event => { event.stopPropagation(); onPreview(); }} className="mx-auto flex h-7 w-7 items-center justify-center rounded-md text-primary-600 transition-colors hover:bg-primary-50 disabled:opacity-30 dark:text-primary-400 dark:hover:bg-primary-950/40"><Icon name={!present ? 'image-off-outline' : isPdfValue(text, row[`${column.key}Type`]) ? 'file-pdf-box' : text ? 'image' : 'paperclip'} size="lg" /></button>;
  }
  if (column.chips) {
    const chips = chipTexts(column, row);
    if (!chips.length) return <>-</>;
    return <div className="flex flex-wrap items-center gap-1.5"><span title="Jumlah" className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary-600 px-1.5 text-xs font-bold text-white">{chips.length}</span>{chips.map((chip, index) => <span key={index} className="inline-flex items-center rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 ring-1 ring-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:ring-primary-900">{chip}</span>)}</div>;
  }
  if (typeof value === 'boolean') return <span className={value ? 'badge-success' : 'badge-danger'}>{cellText(column, row)}</span>;
  if (column.key === 'status') return <span className={statusClass(value)}>{cellText(column, row)}</span>;
  return <>{cellText(column, row)}</>;
}

type Dates = { start: string; end: string };
type FilterModalProps = { def: PageDef; filters: Filter[]; withDates: boolean; dates: Dates; values: Row; lockedKeys: string[]; initial: () => { values: Row; dates: Dates }; onApply: (values: Row, dates: Dates) => void; onClose: () => void };

function FilterModal({ def, filters, withDates, dates, values, lockedKeys, initial, onApply, onClose }: FilterModalProps) {
  const scope = useScope();
  const [draft, setDraft] = useState<Row>(values);
  const [period, setPeriod] = useState(dates);
  const sources = useMemo(() => def.filters || [], [def]);
  const { rows, loading } = useLookupRows(sources, draft, scope, true);
  const apply = () => {
    if (period.start && period.end && period.end < period.start) return toast('Tanggal selesai tidak boleh sebelum tanggal mulai', 'warning');
    onApply(draft, period);
  };
  return (
    <Modal open title="Filter Data" size="lg" onClose={onClose} footer={<><div className="mr-auto"><Button variant="outline" color="secondary" onClick={() => { const next = initial(); setDraft(next.values); setPeriod(next.dates); }}>Reset</Button></div><Button color="secondary" onClick={onClose}>Batal</Button><Button onClick={apply}>Terapkan</Button></>}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {withDates && <><DateInput label="Tanggal Awal" value={period.start} onChange={start => setPeriod({ ...period, start })} /><DateInput label="Tanggal Akhir" value={period.end} onChange={end => setPeriod({ ...period, end })} /></>}
        {filters.map(filter => {
          const parent = filter.lookup?.dependsOn;
          const waiting = !!parent && isEmpty(draft[parent]);
          const parentLabel = sources.find(item => item.key === parent)?.label;
          return <FieldInput key={filter.key} field={waiting ? { ...filter, placeholder: `Pilih ${parentLabel} terlebih dahulu` } : filter} values={draft} rows={rows[filter.key]} loading={loading[filter.key]} disabled={waiting || lockedKeys.includes(filter.key)} onChange={patch => setDraft(current => Object.keys(patch).reduce((next, key) => clearDependents(sources, next, key), { ...current, ...patch }))} />;
        })}
      </div>
    </Modal>
  );
}
