import { useEffect, useState, type ReactNode } from 'react';
import { adminApi, listRows } from '../lib/api';
import AdminPage from '../components/AdminPage';
import { GuideBadge } from '../components/GuideParts';
import Icon from '../components/Icon';
import { Select, TextInput } from '../components/inputs';
import { ActionButton, PageButtons } from '../components/ui';
import { confirmAction, confirmDelete, toast, toastError } from '../lib/feedback';
import PanduanForm from '../forms/PanduanForm';
import { airing, GUIDE, listOf, setGuideStatus } from '../data/guide';
import { formatDate } from '../lib/format';
import type { IconName } from '../data/icons';
import { useAccess, useScope } from '../lib/session';
import type { Row } from '../types';
import PanduanDetail, { longDate } from './PanduanDetail';
import Ucapan from './Ucapan';

const TITLE = 'Panduan & Informasi';
type View = { name: 'form'; id: string | null; from?: string } | { name: 'detail'; id: string } | null;

export default function PanduanPage() {
  const { allInstansi } = useScope();
  return <AdminPage section={allInstansi ? 'Setting Sistem' : 'Informasi'} title={TITLE}><Panduan manage={allInstansi} /></AdminPage>;
}

function Panduan({ manage }: { manage: boolean }) {
  const [view, setView] = useState<View>(null);
  if (view?.name === 'form') return <PanduanForm id={view.id} onBack={() => setView(view.from ? { name: 'detail', id: view.from } : null)} onSaved={() => setView(null)} />;
  if (view?.name === 'detail') return <PanduanDetail id={view.id} manage={manage} onBack={() => setView(null)} onEdit={() => setView({ name: 'form', id: view.id, from: view.id })} />;
  return manage ? <GuideList onOpen={setView} /> : <GuideCards onOpen={id => setView({ name: 'detail', id })} />;
}

function useGuides(pageSize: number) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ jenis: '', status: '', search: '', page: 1 });
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows(GUIDE, { jenis: query.jenis || undefined, status: query.status || undefined, search: query.search || undefined, pageSize, pageNumber: query.page })
      .then(result => { if (active) setData(result); }, error => { if (active) { setData({ items: [], total: 0 }); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, pageSize, version]);
  const search = <TextInput aria-label="Cari" value={text} clearable placeholder="Cari judul..." onChange={value => { setText(value); if (!value) setQuery({ ...query, search: '', page: 1 }); }} onKeyDown={event => { if (event.key === 'Enter') setQuery({ ...query, search: text.trim(), page: 1 }); }} />;
  return { ...data, query, setQuery, loading, search, last: Math.max(1, Math.ceil(data.total / pageSize)), reload: () => setVersion(current => current + 1) };
}

function Segments<T extends string>({ items, value, onChange, dark }: { items: { value: T; label: string; icon: IconName }[]; value: T; onChange: (value: T) => void; dark: string }) {
  return <div role="tablist" className={`flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 ${dark}`}>{items.map(item => <button key={item.value} type="button" role="tab" aria-selected={item.value === value} onClick={() => onChange(item.value)} className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${item.value === value ? 'bg-white text-primary-600 shadow-sm dark:bg-slate-700 dark:text-primary-400' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}><Icon name={item.icon} />{item.label}</button>)}</div>;
}
const Title = ({ text, children }: { text: string; children?: ReactNode }) => <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">{TITLE}</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p></div>{children}</header>;
const idOf = (row: Row) => String(row.id);

/* ── Pengelola: tabel, status, dan ucapan ───────────────────────────── */

type Segment = '' | 'PANDUAN' | 'PENGUMUMAN' | 'UCAPAN';
const SEGMENTS: { value: Segment; label: string; icon: IconName }[] = [{ value: '', label: 'Semua', icon: 'view-list-outline' }, { value: 'PANDUAN', label: 'Panduan', icon: 'book-open-page-variant' }, { value: 'PENGUMUMAN', label: 'Pengumuman', icon: 'bullhorn-outline' }, { value: 'UCAPAN', label: 'Ucapan', icon: 'message-text-outline' }];
const STATUS = [{ value: 'TERBIT', label: 'Terbit' }, { value: 'DRAFT', label: 'Draft' }, { value: 'ARSIP', label: 'Arsip' }];
const HEAD = ['Judul', 'Tujuan', 'Isi', 'Masa Tayang', 'Status', 'Aksi'];
const period = (row: Row) => {
  const start = row.tglMulai ? formatDate(row.tglMulai) : '';
  const end = row.tglSelesai ? formatDate(row.tglSelesai) : '';
  return !start && !end ? 'Tanpa batas waktu' : start && end ? `${start} – ${end}` : start ? `Mulai ${start}` : `Sampai ${end}`;
};
const primary = 'items-center gap-2 rounded-xl bg-primary-600 text-sm font-semibold text-white transition hover:bg-primary-700';

function GuideList({ onOpen }: { onOpen: (view: View) => void }) {
  const guides = useGuides(10);
  const access = useAccess(GUIDE);
  const [segment, setSegment] = useState<Segment>('');
  const { query, setQuery } = guides;
  const greeting = segment === 'UCAPAN';
  const write = () => onOpen({ name: 'form', id: null });
  const change = async (row: Row, status: 'TERBIT' | 'ARSIP') => {
    if (!await confirmAction('Konfirmasi', status === 'TERBIT' ? `Terbitkan "${row.judul}"? Isinya langsung terlihat oleh OPD tujuan.` : `Arsipkan "${row.judul}"? Isinya disimpan tetapi tidak lagi tampil.`)) return;
    try { await setGuideStatus(row.id, status); toast('Status berhasil diubah'); guides.reload(); } catch (error) { toastError(error); }
  };
  const remove = async (row: Row) => {
    if (!await confirmDelete(String(row.judul), { text: `"${row.judul}" akan dihapus dari daftar.` })) return;
    try {
      await adminApi({ path: `${GUIDE}/${idOf(row)}`, method: 'DELETE' });
      toast('Data berhasil dihapus');
      if (guides.items.length === 1 && query.page > 1) setQuery({ ...query, page: query.page - 1 });
      else guides.reload();
    } catch (error) { toastError(error); }
  };
  return (
    <div className="space-y-5">
      <Title text="Tulis petunjuk pemakaian aplikasi, pengumuman untuk seluruh OPD atau OPD tertentu, dan ucapan untuk tulisan berjalan aplikasi mobile.">{!greeting && access.can('CREATE') && <button type="button" onClick={write} className={`flex min-h-11 px-5 shadow-sm shadow-primary-600/20 ${primary}`}><Icon name="pencil-plus-outline" size="lg" /> Tulis Baru</button>}</Title>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <Segments items={SEGMENTS} value={segment} dark="dark:bg-slate-900/50" onChange={value => { setSegment(value); if (value !== 'UCAPAN') setQuery({ ...query, jenis: value, page: 1 }); }} />
          {!greeting && <div className="ml-auto flex flex-wrap items-center gap-2"><div className="w-52">{guides.search}</div><div className="w-40"><Select value={query.status} options={STATUS} placeholder="Semua Status" onChange={status => setQuery({ ...query, status, page: 1 })} /></div></div>}
        </div>
        {greeting ? <Ucapan /> : <>
          <div className="jtl-cards overflow-x-auto max-sm:p-4"><table className="w-full text-sm" aria-busy={guides.loading}>
            <thead className="bg-slate-50 dark:bg-slate-900/40"><tr className="text-left text-slate-600 dark:text-slate-300">{HEAD.map(title => <th key={title} className={`px-4 py-3 font-semibold ${title === 'Isi' ? 'text-center' : title === 'Aksi' ? 'text-right' : ''}`}>{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {guides.loading ? [1, 2, 3].map(item => <tr key={item}><td colSpan={6} className="px-4 py-4"><div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700" /></td></tr>)
                : !guides.items.length ? <tr><td colSpan={6} className="px-4 py-16 text-center"><Icon name="book-open-page-variant" size={48} className="mx-auto !block text-slate-300 dark:text-slate-600" /><p className="mt-2 font-medium text-slate-600 dark:text-slate-300">Belum ada panduan atau pengumuman</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Mulai dengan menulis satu petunjuk pemakaian aplikasi.</p>{access.can('CREATE') && <button type="button" onClick={write} className={`mt-4 inline-flex px-4 py-2 ${primary}`}><Icon name="pencil-plus-outline" /> Tulis Baru</button>}</td></tr>
                : guides.items.map(row => {
                  const offices = listOf<string>(row.instansiList);
                  const air = airing(row.tglMulai, row.tglSelesai);
                  const counts = [['jumlahLampiran', 'Lampiran', 'paperclip', ''], ['jumlahVideo', 'Video', 'youtube', 'text-red-500'], ['jumlahDrive', 'Google Drive', 'google-drive', 'text-emerald-500']] as const;
                  return (
                    <tr key={idOf(row)} className="transition hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <td data-label="Judul" data-card="title" className="max-w-md px-4 py-3"><div className="mb-1 flex flex-wrap items-center gap-1.5"><GuideBadge value={row.jenis} small /><GuideBadge value={row.prioritas} small />{!!row.disematkan && <span title="Disematkan di atas daftar pembaca" className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400"><Icon name="pin" size="xs" /> Disematkan</span>}</div><button type="button" onClick={() => onOpen({ name: 'detail', id: idOf(row) })} className="text-left font-semibold text-slate-800 hover:text-primary-600 dark:text-slate-100">{String(row.judul)}</button>{!!row.ringkasan && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{String(row.ringkasan)}</p>}</td>
                      <td data-label="Tujuan" className="px-4 py-3">{row.semuaInstansi ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-950/50 dark:text-primary-300"><Icon name="earth" size="xs" /> Semua OPD</span> : <div className="flex flex-wrap items-center gap-1">{offices.slice(0, 2).map(name => <span key={name} title={name} className="max-w-[10rem] truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">{name}</span>)}{offices.length > 2 && <span title={offices.join(', ')} className="text-[11px] font-medium text-slate-500 dark:text-slate-400">+{offices.length - 2}</span>}</div>}</td>
                      <td data-label="Isi" className="px-4 py-3"><div className="flex items-center justify-center gap-3 text-slate-400">{counts.map(([key, title, icon, color]) => !!row[key] && <span key={key} title={title} className={`flex items-center gap-1 text-xs ${color}`}><Icon name={icon} /> {String(row[key])}</span>)}{!counts.some(([key]) => row[key]) && <span className="text-xs">—</span>}</div></td>
                      <td data-label="Masa tayang" className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{period(row)}{row.status === 'TERBIT' && air !== 'aktif' && <span className="mt-0.5 block text-[11px] font-medium text-amber-600 dark:text-amber-400"><Icon name="clock-alert-outline" size="xs" /> {air === 'belum' ? 'Belum mulai tayang' : 'Masa tayang berakhir'}</span>}</td>
                      <td data-label="Status" className="px-4 py-3"><GuideBadge value={row.status} /><span title="Jumlah dibaca" className="mt-1 block text-[11px] text-slate-400"><Icon name="eye-outline" size="xs" /> {String(row.jumlahDilihat ?? 0)}</span></td>
                      <td data-card="actions" className="px-4 py-3"><div className="flex items-center justify-end gap-1"><ActionButton icon="eye-outline" label="Lihat" color="slate" onClick={() => onOpen({ name: 'detail', id: idOf(row) })} />{access.can('UPDATE') && <><ActionButton icon="pencil-outline" label="Ubah" onClick={() => onOpen({ name: 'form', id: idOf(row) })} />{row.status !== 'TERBIT' ? <ActionButton icon="send-outline" label="Terbitkan" color="green" onClick={() => void change(row, 'TERBIT')} /> : <ActionButton icon="archive-outline" label="Arsipkan" color="amber" onClick={() => void change(row, 'ARSIP')} />}</>}{access.can('DELETE') && <ActionButton icon="delete-outline" label="Hapus" color="red" onClick={() => void remove(row)} />}</div></td>
                    </tr>
                  );
                })}
            </tbody>
          </table></div>
          {guides.last > 1 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-700"><span className="text-sm text-slate-500 dark:text-slate-400">Total {guides.total} data</span><PageButtons page={query.page} last={guides.last} onChange={page => setQuery({ ...query, page })} /></div>}
        </>}
      </div>
    </div>
  );
}

/* ── Pembaca: kartu informasi untuk instansinya ─────────────────────── */

const READER: { value: string; label: string; icon: IconName }[] = [{ value: '', label: 'Semua', icon: 'view-dashboard-outline' }, { value: 'PENGUMUMAN', label: 'Pengumuman', icon: 'bullhorn-outline' }, { value: 'PANDUAN', label: 'Panduan', icon: 'book-open-page-variant' }];

function GuideCards({ onOpen }: { onOpen: (id: string) => void }) {
  const guides = useGuides(9);
  const { query, setQuery } = guides;
  return (
    <div className="space-y-5">
      <Title text="Petunjuk pemakaian aplikasi dan pengumuman yang ditujukan untuk instansi Anda." />
      <div className="flex flex-wrap items-center gap-3"><Segments items={READER} value={query.jenis} dark="dark:bg-slate-800" onChange={jenis => setQuery({ ...query, jenis, page: 1 })} /><div className="ml-auto w-full sm:w-64">{guides.search}</div></div>
      {guides.loading ? <div role="status" aria-label="Memuat" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />)}</div>
        : !guides.items.length ? <div className="rounded-2xl border border-slate-200 bg-white px-4 py-20 text-center dark:border-slate-700 dark:bg-slate-800"><Icon name="information-outline" size={48} className="mx-auto !block text-slate-300 dark:text-slate-600" /><p className="mt-2 font-medium text-slate-600 dark:text-slate-300">Belum ada informasi untuk instansi Anda</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Panduan dan pengumuman baru akan muncul di halaman ini.</p></div>
        : <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{guides.items.map(row => (
            <button key={idOf(row)} type="button" onClick={() => onOpen(idOf(row))} className={`group flex flex-col rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-800 ${row.disematkan ? 'border-amber-300 dark:border-amber-700/60' : 'border-slate-200 dark:border-slate-700'}`}>
              <span className="mb-2 flex w-full flex-wrap items-center gap-1.5"><GuideBadge value={row.jenis} small /><GuideBadge value={row.prioritas} small />{!!row.disematkan && <span title="Disematkan" className="ml-auto text-amber-500"><Icon name="pin" /></span>}</span>
              <h2 className="line-clamp-2 font-bold text-slate-900 transition group-hover:text-primary-600 dark:text-white">{String(row.judul)}</h2>
              {row.ringkasan ? <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-slate-500 dark:text-slate-400">{String(row.ringkasan)}</p> : <span className="flex-1" />}
              <span className="mt-3 flex w-full items-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-400 dark:border-slate-700">{!!row.tglTerbit && <span><Icon name="calendar-outline" size="sm" /> {longDate(row.tglTerbit)}</span>}{!!row.kategori && <span className="truncate"><Icon name="tag-outline" size="sm" /> {String(row.kategori)}</span>}<span className="ml-auto flex items-center gap-2">{!!row.jumlahVideo && <span title="Video" className="text-red-500"><Icon name="youtube" /></span>}{!!row.jumlahDrive && <span title="Google Drive" className="text-emerald-500"><Icon name="google-drive" /></span>}{!!row.jumlahLampiran && <span title="Lampiran" className="flex items-center gap-0.5"><Icon name="paperclip" />{String(row.jumlahLampiran)}</span>}</span></span>
            </button>
          ))}</div>
          {guides.last > 1 && <div className="flex justify-end"><PageButtons page={query.page} last={guides.last} onChange={page => setQuery({ ...query, page })} /></div>}
        </>}
    </div>
  );
}
