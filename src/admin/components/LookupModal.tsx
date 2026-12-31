import { useEffect, useRef, useState } from 'react';
import { listRows, pagingParams } from '../lib/api';
import { toastError } from '../lib/feedback';
import type { Row } from '../types';
import Icon from './Icon';
import { TextInput } from './inputs';
import { Modal, PageButtons } from './ui';

type Props = {
  open: boolean;
  title: string;
  endpoint: string;
  columns: { key: string; title: string }[];
  params?: Row;
  searchPlaceholder?: string;
  /** Baris yang sudah dipilih tidak bisa dipilih lagi. */
  selectedIds?: string[];
  onSelect: (row: Row) => void;
  onClose: () => void;
};

/** Jendela pilih data bertabel dengan pencarian server, sortir, dan navigasi papan ketik. */
export default function LookupModal(props: Props) {
  return props.open ? <LookupTable {...props} /> : null;
}

function LookupTable({ title, endpoint, columns, params, searchPlaceholder, selectedIds = [], onSelect, onClose }: Props) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ keyword: '', page: 1, pageSize: 10, sortBy: '', sortType: 'asc' });
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState(-1);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const paramText = JSON.stringify(params || {});

  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows(endpoint, { q: query.keyword || undefined, ...pagingParams(query.page, query.pageSize), sortBy: query.sortBy || undefined, sortType: query.sortBy ? query.sortType : undefined, ...JSON.parse(paramText) as Row })
      .then(result => { if (active) { setRows(result.items); setTotal(result.total); setCursor(-1); } })
      .catch(error => { if (active) { setRows([]); setTotal(0); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, paramText, query]);

  const taken = (row: Row) => selectedIds.includes(String(row.id));
  const choose = (row: Row) => { if (!taken(row)) { onSelect(row); onClose(); } };
  const move = (step: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, cursor + step));
    setCursor(next);
    bodyRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <Modal open title={title} size="2xl" onClose={onClose}>
      <div className="mb-4">
        <TextInput autoFocus aria-label="Cari" value={text} clearable placeholder={searchPlaceholder || 'Cari (Tekan Enter)'} prefix={<Icon name="magnify" size="lg" />}
          onChange={value => { setText(value); if (!value && query.keyword) setQuery({ ...query, keyword: '', page: 1 }); }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
            else if (event.key === 'Enter') {
              event.preventDefault();
              if (rows[cursor] && text.trim() === query.keyword) choose(rows[cursor]);
              else setQuery({ ...query, keyword: text.trim(), page: 1 });
            }
          }} />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700">
        <div className="max-h-[52vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-700 dark:text-slate-300">
              <tr>{columns.map(column => (
                <th key={column.key} className="px-4 py-3 font-semibold">
                  <button type="button" onClick={() => setQuery({ ...query, page: 1, sortBy: column.key, sortType: query.sortBy === column.key && query.sortType === 'asc' ? 'desc' : 'asc' })} className="flex items-center gap-1 font-semibold uppercase hover:text-primary-600 dark:hover:text-primary-400">{column.title} <Icon name={query.sortBy === column.key ? query.sortType === 'asc' ? 'chevron-up' : 'chevron-down' : 'unfold-more-horizontal'} className="opacity-70" /></button>
                </th>
              ))}</tr>
            </thead>
            <tbody ref={bodyRef}>
              {loading && !rows.length ? <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-500">Memuat...</td></tr>
                : !rows.length ? <tr><td colSpan={columns.length} className="px-4 py-10 text-center"><Icon name="inbox-outline" size="3xl" className="mx-auto text-slate-300 dark:text-slate-600" /><p className="mt-2 text-slate-500">Data tidak ditemukan</p></td></tr>
                : rows.map((row, index) => (
                  <tr key={String(row.id ?? index)} onClick={() => choose(row)} className={`border-t border-slate-100 dark:border-slate-700/60 ${taken(row) ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-primary-50/60 dark:hover:bg-primary-950/20'} ${index === cursor ? 'bg-primary-50 dark:bg-primary-950/40' : ''} ${loading ? 'opacity-50' : ''}`}>
                    {columns.map((column, position) => (
                      <td key={column.key} className="px-4 py-2.5 text-slate-700 dark:text-slate-200">
                        {String(row[column.key] ?? '') || '-'}
                        {position === 0 && taken(row) && <span className="ml-2 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"><Icon name="check" size="xs" />Dipilih</span>}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-900/30">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            <span>Tampilkan</span>
            <select aria-label="Jumlah baris per halaman" value={query.pageSize} onChange={event => setQuery({ ...query, page: 1, pageSize: Number(event.target.value) })} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">{[10, 25, 50, 100].map(size => <option key={size}>{size}</option>)}</select>
            <span>dari {total.toLocaleString('id-ID')} data</span>
          </div>
          <PageButtons page={query.page} last={Math.max(1, Math.ceil(total / query.pageSize))} onChange={page => setQuery({ ...query, page })} />
        </div>
      </div>
      <p className="mt-2 hidden items-center gap-1 text-xs text-slate-500 dark:text-slate-400 md:flex"><Icon name="keyboard-outline" size="sm" />Gunakan panah atas/bawah untuk berpindah dan Enter untuk memilih.</p>
    </Modal>
  );
}
