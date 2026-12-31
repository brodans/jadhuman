import { useEffect, useRef, useState } from 'react';
import { listRows } from '../lib/api';
import { toastError } from '../lib/feedback';
import { useScope } from '../lib/session';
import type { Row } from '../types';
import Icon from './Icon';
import { TextInput } from './inputs';
import { Button, Modal, PageButtons } from './ui';

export const nipOf = (row: Row) => { const nip = String(row.nip || '').trim(); return nip || '-'; };
export const jabatanOf = (row: Row) => [row.jabatan || row.namaJabatan, row.rumpunJabatan].filter(Boolean).join(' - ') || '-';
export const instansiOf = (row: Row) => String(row.instansi || row.namaInstansi || '-');
const statusOf = (row: Row) => String(row.statusPegawai || row.status || '-');

type Props = { open: boolean; multiple?: boolean; selectedIds?: string[]; onSelect: (rows: Row[]) => void; onClose: () => void };

/** Jendela pilih pegawai; mode banyak memakai kotak centang dan tombol tambah. */
export default function PegawaiModal(props: Props) {
  return props.open ? <PegawaiTable {...props} /> : null;
}

function PegawaiTable({ multiple, selectedIds = [], onSelect, onClose }: Props) {
  const scope = useScope();
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ search: '', page: 1, pageSize: 10 });
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<Row[]>([]);
  const [cursor, setCursor] = useState(-1);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const kodeInstansi = scope.locked ? scope.kodeInstansi : undefined;

  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows('/pegawai', { q: query.search || undefined, search: query.search || undefined, pageNumber: query.page, page: query.page, pageSize: query.pageSize, kodeInstansi })
      .then(result => { if (active) { setRows(result.items); setTotal(result.total); setCursor(-1); } })
      .catch(error => { if (active) { setRows([]); setTotal(0); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, kodeInstansi]);

  const taken = (row: Row) => selectedIds.includes(String(row.id));
  const isPicked = (row: Row) => picked.some(item => item.id === row.id);
  const choose = (row: Row) => {
    if (taken(row)) return;
    if (multiple) setPicked(current => current.some(item => item.id === row.id) ? current.filter(item => item.id !== row.id) : [...current, row]);
    else { onSelect([row]); onClose(); }
  };
  const move = (step: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, cursor + step));
    setCursor(next);
    bodyRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  const columns = ['NIP', 'Nama', 'Jabatan', 'Instansi', 'Status'];
  const message = loading ? 'Memuat data...' : 'Data pegawai tidak ditemukan';

  return (
    <Modal open title="Pilih Pegawai" size="2xl" onClose={onClose} footer={<>
      {multiple && <span className="mr-auto self-center text-sm text-slate-500 dark:text-slate-400">{picked.length} pegawai dipilih</span>}
      <Button variant="ghost" color="secondary" onClick={onClose}>Batal</Button>
      {multiple && <Button icon="account-multiple-plus-outline" disabled={!picked.length} onClick={() => { onSelect(picked); onClose(); }}>Tambahkan</Button>}
    </>}>
      <div className="space-y-4">
        <TextInput autoFocus aria-label="Cari pegawai" value={text} onChange={setText} prefix={<Icon name="magnify" size="lg" />} placeholder="Cari NIP, nama, jabatan, atau instansi (tekan Enter)..."
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
            else if (event.key === 'Enter') {
              event.preventDefault();
              if (rows[cursor] && text.trim() === query.search) choose(rows[cursor]);
              else setQuery({ ...query, search: text.trim(), page: 1 });
            }
          }} />
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 md:block">
          <table className="w-full text-sm">
            <thead className="bg-primary-500 text-left text-white"><tr>{multiple && <th className="w-10 px-4 py-2.5"><span className="sr-only">Pilih</span></th>}{columns.map(column => <th key={column} className="px-4 py-2.5 font-semibold">{column}</th>)}</tr></thead>
            <tbody ref={bodyRef} className="divide-y divide-slate-200 dark:divide-slate-700">
              {loading || !rows.length ? <tr><td colSpan={multiple ? 6 : 5} className="px-4 py-8 text-center text-slate-500">{message}</td></tr> : rows.map((row, index) => (
                <tr key={String(row.id)} aria-selected={index === cursor} onClick={() => { setCursor(index); choose(row); }}
                  className={`transition-colors ${taken(row) ? 'cursor-default bg-slate-50 text-slate-400 dark:bg-slate-800/60 dark:text-slate-500' : 'cursor-pointer hover:bg-primary-50 dark:hover:bg-slate-700/50'} ${isPicked(row) ? 'bg-primary-50/70 dark:bg-primary-950/30' : ''} ${index === cursor ? '!bg-primary-100 shadow-[inset_3px_0_0_var(--color-primary-500)] dark:!bg-primary-900/40' : ''}`}>
                  {multiple && <td className="px-4 py-2.5"><input type="checkbox" aria-label={`Pilih ${row.nama}`} title={taken(row) ? 'Sudah dipilih' : 'Pilih'} checked={taken(row) || isPicked(row)} disabled={taken(row)} readOnly className="h-4 w-4 accent-primary-600" /></td>}
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs">{nipOf(row)}</td>
                  <td className="px-4 py-2.5 font-medium">{String(row.nama || '-')}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{jabatanOf(row)}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{instansiOf(row)}</td>
                  <td className="px-4 py-2.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">{statusOf(row)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2 md:hidden">
          {loading || !rows.length ? <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-600"><Icon name={loading ? 'loading' : 'account-search-outline'} size={30} className="mx-auto mb-1 !block text-slate-400" />{message}</div> : rows.map(row => (
            <button key={String(row.id)} type="button" disabled={taken(row)} onClick={() => choose(row)} className={`w-full rounded-xl border p-3 text-left transition active:scale-[0.99] disabled:opacity-50 ${isPicked(row) ? 'border-primary-400 bg-primary-50/70 dark:border-primary-600 dark:bg-primary-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{String(row.nama || '-')}</p><p className="mt-0.5 font-mono text-xs text-slate-500">NIP {nipOf(row)}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">{statusOf(row)}</span></div>
              <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"><p className="flex items-start gap-2"><Icon name="briefcase-outline" className="mt-0.5 text-primary-500" />{jabatanOf(row)}</p><p className="flex items-start gap-2"><Icon name="office-building-outline" className="mt-0.5 text-primary-500" />{instansiOf(row)}</p></div>
              <span className="mt-3 flex items-center justify-end gap-1 text-xs font-semibold text-primary-600 dark:text-primary-400">{multiple ? <><Icon name={taken(row) || isPicked(row) ? 'checkbox-marked' : 'checkbox-blank-outline'} />{taken(row) ? 'Sudah dipilih' : isPicked(row) ? 'Dipilih' : 'Pilih pegawai'}</> : <>Pilih pegawai<Icon name="chevron-right" /></>}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><span>Tampilkan</span><select aria-label="Jumlah baris" value={query.pageSize} onChange={event => setQuery({ ...query, page: 1, pageSize: Number(event.target.value) })} className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-800">{[10, 25, 50].map(size => <option key={size}>{size}</option>)}</select><span>Dari {total} data</span></div>
          <PageButtons page={query.page} last={Math.max(1, Math.ceil(total / query.pageSize))} onChange={page => setQuery({ ...query, page })} />
        </div>
      </div>
    </Modal>
  );
}
