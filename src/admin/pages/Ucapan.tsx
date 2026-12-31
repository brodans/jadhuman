import { useEffect, useState } from 'react';
import { adminApi, listRows } from '../lib/api';
import Icon from '../components/Icon';
import { Switch, TextInput } from '../components/inputs';
import { ActionButton, Button, Modal, PageButtons } from '../components/ui';
import { confirmAction, confirmDelete, toast, toastError } from '../lib/feedback';
import { formatDate } from '../lib/format';
import type { Row } from '../types';

const ENDPOINT = '/system/ucapan';
const PAGE_SIZE = 10;
const MAX_LENGTH = 500;

/** Ucapan yang tampil sebagai tulisan berjalan di aplikasi mobile; hanya satu yang aktif. */
export default function Ucapan() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ search: '', page: 1 });
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<{ id: string; teks: string; aktif: boolean } | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    listRows(ENDPOINT, { search: query.search || undefined, pageSize: PAGE_SIZE, pageNumber: query.page })
      .then(result => { if (active) setData(result); }, error => { if (active) { setData({ items: [], total: 0 }); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, version]);
  const reload = () => setVersion(current => current + 1);
  const current = data.items.find(row => row.aktif);
  const open = (row?: Row) => { setTried(false); setForm(row ? { id: String(row.id), teks: String(row.teks || ''), aktif: !!row.aktif } : { id: '', teks: '', aktif: !current }); };
  const clean = (form?.teks || '').replace(/\s+/g, ' ').trim();

  const save = async () => {
    setTried(true);
    if (!form || !clean || form.teks.length > MAX_LENGTH) return;
    setSaving(true);
    try {
      await adminApi({ path: form.id ? `${ENDPOINT}/${form.id}` : ENDPOINT, method: form.id ? 'PUT' : 'POST', payload: { teks: clean, aktif: form.aktif } });
      toast('Ucapan berhasil disimpan');
      setForm(null);
      if (!form.id && query.page > 1) setQuery({ ...query, page: 1 });
      else reload();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  const activate = async (row: Row, aktif: boolean) => {
    const message = !aktif ? 'Nonaktifkan ucapan ini? Aplikasi mobile tidak menampilkan tulisan berjalan sampai ada ucapan lain yang diaktifkan.'
      : current && current.id !== row.id ? 'Aktifkan ucapan ini? Ucapan yang sedang aktif akan dinonaktifkan otomatis.' : 'Aktifkan ucapan ini? Ucapan akan tampil sebagai tulisan berjalan di aplikasi mobile.';
    if (!await confirmAction('Konfirmasi', message)) return;
    try { await adminApi({ path: `${ENDPOINT}/${row.id}/aktif`, method: 'PUT', payload: { aktif } }); toast(aktif ? 'Ucapan diaktifkan' : 'Ucapan dinonaktifkan'); reload(); } catch (error) { toastError(error); }
  };
  const remove = async (row: Row) => {
    if (!await confirmDelete('Ucapan', { text: row.aktif ? 'Ucapan yang sedang aktif ini akan dihapus dan berhenti tampil di aplikasi mobile.' : 'Ucapan ini akan dihapus dari daftar.' })) return;
    try {
      await adminApi({ path: `${ENDPOINT}/${row.id}`, method: 'DELETE' });
      toast('Data berhasil dihapus');
      if (data.items.length === 1 && query.page > 1) setQuery({ ...query, page: query.page - 1 });
      else reload();
    } catch (error) { toastError(error); }
  };
  const left = MAX_LENGTH - (form?.teks.length || 0);

  return <>
    <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
      {current ? <><p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><span className="size-2 rounded-full bg-emerald-500" /> Sedang tampil di aplikasi mobile</p><div aria-label={String(current.teks)} className="ucapan-jalan overflow-hidden rounded-lg bg-primary-600 py-2 text-sm font-medium text-white"><span aria-hidden="true">{String(current.teks)}</span></div></>
        : !loading && <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"><Icon name="information-outline" /> Belum ada ucapan aktif — aplikasi mobile tidak menampilkan tulisan berjalan.</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div className="w-64"><TextInput aria-label="Cari" value={text} clearable placeholder="Cari ucapan..." onChange={value => { setText(value); if (!value) setQuery({ search: '', page: 1 }); }} onKeyDown={event => { if (event.key === 'Enter') setQuery({ search: text.trim(), page: 1 }); }} /></div><button type="button" onClick={() => open()} className="ml-auto flex min-h-9 items-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700"><Icon name="plus" size="lg" /> Tambah Ucapan</button></div>
    <div className="jtl-cards overflow-x-auto max-sm:p-4"><table className="w-full text-sm" aria-busy={loading}>
      <thead className="bg-slate-50 dark:bg-slate-900/40"><tr className="text-left text-slate-600 dark:text-slate-300">{['Ucapan', 'Status', 'Diperbarui', 'Aksi'].map(title => <th key={title} className={`px-4 py-3 font-semibold ${title === 'Aksi' ? 'text-right' : ''}`}>{title}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
        {loading ? [1, 2, 3].map(item => <tr key={item}><td colSpan={4} className="px-4 py-4"><div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700" /></td></tr>)
          : !data.items.length ? <tr><td colSpan={4} className="px-4 py-16 text-center"><Icon name="message-text-outline" size={48} className="mx-auto !block text-slate-300 dark:text-slate-600" /><p className="mt-2 font-medium text-slate-600 dark:text-slate-300">Belum ada ucapan</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Contoh: Selamat Hari Raya Idul Fitri, Minal Aidin wal Faizin, Mohon Maaf Lahir dan Batin.</p></td></tr>
          : data.items.map(row => (
            <tr key={String(row.id)} className="transition hover:bg-slate-50 dark:hover:bg-slate-700/40">
              <td data-label="Ucapan" data-card="title" className="max-w-xl px-4 py-3 text-slate-800 dark:text-slate-100">{String(row.teks)}</td>
              <td data-label="Status" className="whitespace-nowrap px-4 py-3">{row.aktif ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30"><Icon name="check-circle-outline" size="xs" /> Aktif</span> : <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">Nonaktif</span>}</td>
              <td data-label="Diperbarui" className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{formatDate(row.updatedAt || row.createdAt, true)}{!!(row.updatedBy || row.createdBy) && <span className="block">{String(row.updatedBy || row.createdBy)}</span>}</td>
              <td data-card="actions" className="px-4 py-3"><div className="flex items-center justify-end gap-1">{row.aktif ? <ActionButton icon="pause-circle-outline" label="Nonaktifkan" color="amber" onClick={() => void activate(row, false)} /> : <ActionButton icon="play-circle-outline" label="Aktifkan" color="green" onClick={() => void activate(row, true)} />}<ActionButton icon="pencil-outline" label="Ubah" onClick={() => open(row)} /><ActionButton icon="delete-outline" label="Hapus" color="red" onClick={() => void remove(row)} /></div></td>
            </tr>
          ))}
      </tbody>
    </table></div>
    {data.total > PAGE_SIZE && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 dark:border-slate-700"><span className="text-sm text-slate-500 dark:text-slate-400">Total {data.total} data</span><PageButtons page={query.page} last={Math.ceil(data.total / PAGE_SIZE)} onChange={page => setQuery({ ...query, page })} /></div>}
    {form && (
      <Modal open persistent={saving} size="md" title={form.id ? 'Ubah Ucapan' : 'Tambah Ucapan'} onClose={() => setForm(null)} footer={<><Button variant="outline" color="secondary" disabled={saving} onClick={() => setForm(null)}>Batal</Button><Button loading={saving} onClick={() => void save()}>Simpan</Button></>}>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
          <div>
            <label htmlFor="teks-ucapan" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Teks Ucapan <span className="text-red-500">*</span></label>
            <textarea id="teks-ucapan" rows={4} maxLength={MAX_LENGTH} value={form.teks} onChange={event => setForm({ ...form, teks: event.target.value })} placeholder="Contoh: Selamat Hari Raya Idul Fitri 1448 H, Minal Aidin wal Faizin, Mohon Maaf Lahir dan Batin." className={`w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:bg-slate-900 dark:text-slate-100 ${tried && !clean ? 'border-red-400' : 'border-slate-300 dark:border-slate-600'}`} />
            <div className="mt-1 flex justify-between text-xs"><span className="text-red-500">{tried && !clean ? 'Teks ucapan wajib diisi' : ''}</span><span className={left < 50 ? 'text-amber-600' : 'text-slate-400'}>{form.teks.length}/{MAX_LENGTH}</span></div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Teks polos satu baris; ditampilkan sebagai tulisan berjalan di aplikasi mobile.</p>
          </div>
          <Switch label="Aktif" hint={current && String(current.id) !== form.id ? 'Mengaktifkan ucapan ini akan menonaktifkan ucapan yang sedang aktif.' : 'Hanya satu ucapan yang bisa aktif.'} checked={form.aktif} onChange={aktif => setForm({ ...form, aktif })} />
        </form>
      </Modal>
    )}
  </>;
}
