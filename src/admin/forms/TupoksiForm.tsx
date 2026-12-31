import { useEffect, useState } from 'react';
import { adminApi, lookupRows, readRow } from '../lib/api';
import Icon from '../components/Icon';
import { Autocomplete, type Choice } from '../components/inputs';
import LookupModal from '../components/LookupModal';
import { ActionButton, Button, FormHeader, PageButtons } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { useScope } from '../lib/session';
import type { FormProps, Row } from '../types';
import { FormSection, Problem, useRecord } from './FormKit';

const ENDPOINT = '/absensi/setting-tupoksi';
const PAGE_SIZE = 10;
type Item = { id: unknown; idTupoksi: string; nama: string };
const choices = (rows: Row[]): Choice[] => rows.map(row => ({ value: String(row.kode), label: String(row.nama ?? row.kode) }));

export default function TupoksiForm({ id, onBack }: FormProps) {
  const scope = useScope();
  const [instansi, setInstansi] = useState(scope.locked ? scope.kodeInstansi : '');
  const [unor, setUnor] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [instansiChoices, setInstansiChoices] = useState<Choice[]>([]);
  const [unorChoices, setUnorChoices] = useState<Choice[]>([]);
  const [unorLoading, setUnorLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { lookupRows('/instansi').then(rows => setInstansiChoices(choices(rows)), toastError); }, []);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${ENDPOINT}/${encodeURIComponent(recordId)}`);
    if (!scope.locked) setInstansi(String(row.kodeInstansi || ''));
    setUnor(String(row.kodeUnor || ''));
    setItems((Array.isArray(row.listDetail) ? row.listDetail as Row[] : []).map(item => ({ id: item.id ?? null, idTupoksi: String(item.idTupoksi ?? ''), nama: String(item.namaTupoksi || '') })));
  });
  useEffect(() => {
    setUnorChoices([]);
    if (!instansi) return;
    let active = true;
    setUnorLoading(true);
    lookupRows('/unit-organisasi-kerja', { kodeInstansi: instansi }).then(rows => { if (active) setUnorChoices(choices(rows)); }, error => { if (active) toastError(error); }).finally(() => { if (active) setUnorLoading(false); });
    return () => { active = false; };
  }, [instansi]);

  const last = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, last);
  const start = (current - 1) * PAGE_SIZE;
  const shown = items.slice(start, start + PAGE_SIZE);
  const submit = async () => {
    setTried(true);
    if (!instansi) return toast('Instansi wajib dipilih', 'warning');
    if (!items.length) return toast('Tambahkan minimal satu tupoksi', 'warning');
    setSaving(true);
    try {
      await adminApi({ path: id ? `${ENDPOINT}/${encodeURIComponent(id)}` : ENDPOINT, method: id ? 'PUT' : 'POST', payload: { kodeInstansi: instansi, kodeUnor: unor || null, listDetail: items.map(item => ({ id: item.id, idTupoksi: item.idTupoksi })) } });
      toast(id ? 'Data Berhasil Diperbarui' : 'Data Berhasil Disimpan');
      onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  const th = 'border-b border-slate-200 px-4 py-2.5 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200';

  return (
    <div>
      <FormHeader title={`${id ? 'Ubah' : 'Tambah'} Setting Tupoksi`} description="Tentukan tupoksi yang berlaku untuk sebuah instansi dan unit kerja." onBack={onBack} />
      {failure ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">{failure}</div>
        : loading ? <div role="status" aria-label="Memuat" className="space-y-5">{[1, 2].map(item => <div key={item} className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />)}</div> : (
        <form className="space-y-5" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <FormSection id="bagian-instansi" icon="office-building-outline" title="Instansi & Unit Kerja" description="Setting ini berlaku untuk pegawai pada unit kerja yang dipilih." bad={tried && !instansi}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Autocomplete label="Instansi" required disabled={scope.locked} clearable={!scope.locked} value={instansi} options={instansiChoices} placeholder="Cari instansi..." onChange={value => { setInstansi(value); setUnor(''); }} />
              <Autocomplete label="Unit Kerja" disabled={!instansi || unorLoading} value={unor} options={unorChoices} placeholder={!instansi ? 'Pilih instansi terlebih dahulu' : unorLoading ? 'Memuat unit kerja...' : 'Cari unit kerja...'} onChange={setUnor} />
            </div>
          </FormSection>
          <FormSection id="bagian-tupoksi" icon="clipboard-text-outline" tone="violet" title="Daftar Tupoksi" description="Cari tupoksi lewat dialog, lalu tambahkan ke daftar di bawah." bad={tried && !items.length} tools={<Button size="sm" icon="plus" onClick={() => setPicking(true)}>Tambah Tupoksi</Button>}>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700"><table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50"><tr><th className={`${th} w-16 border-r text-center`}>No.</th><th className={`${th} border-r text-left`}>Jenis Tupoksi</th><th className={`${th} w-24 text-center`}>Aksi</th></tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {shown.map((item, index) => <tr key={item.idTupoksi}><td className="border-r border-slate-200 px-4 py-2.5 text-center text-slate-500 dark:border-slate-700">{start + index + 1}.</td><td className="border-r border-slate-200 px-4 py-2.5 text-slate-800 dark:border-slate-700 dark:text-slate-100">{item.nama || item.idTupoksi}</td><td className="px-4 py-2.5 text-center"><ActionButton icon="delete-outline" label="Hapus" color="red" onClick={() => setItems(items.filter(other => other !== item))} /></td></tr>)}
                {!items.length && <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400"><span className="flex items-center justify-center gap-2"><Icon name="clipboard-off-outline" size="2xl" className="opacity-50" /> Belum ada tupoksi dipilih</span></td></tr>}
              </tbody>
            </table></div>
            {items.length > PAGE_SIZE && <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-slate-500 dark:text-slate-400">Menampilkan {start + 1}–{start + shown.length} Dari {items.length} tupoksi</span><PageButtons page={current} last={last} onChange={setPage} /></div>}
            {tried && !items.length && <Problem>Tambahkan minimal satu tupoksi</Problem>}
          </FormSection>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={onBack} className="min-h-11 rounded-xl px-5 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Batal</button>
            <button type="submit" disabled={saving} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"><Icon name={saving ? 'loading' : 'content-save-outline'} size="lg" /> {saving ? 'Menyimpan...' : id ? 'Simpan Perubahan' : 'Simpan Setting'}</button>
          </div>
        </form>
      )}
      <LookupModal open={picking} title="Pilih Tupoksi" endpoint="/tupoksi" columns={[{ key: 'nama', title: 'Jenis Tupoksi' }]} searchPlaceholder="Cari tupoksi (Tekan Enter)" selectedIds={items.map(item => item.idTupoksi)} onClose={() => setPicking(false)}
        onSelect={row => { setItems([...items, { id: null, idTupoksi: String(row.id), nama: String(row.nama || '') }]); setPage(Math.ceil((items.length + 1) / PAGE_SIZE)); }} />
    </div>
  );
}
