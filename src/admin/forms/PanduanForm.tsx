import { useEffect, useRef, useState, type DragEvent } from 'react';
import { adminApi, lookupRows, readRow, uploadLampiran } from '../lib/api';
import { GuideFiles } from '../components/GuideParts';
import Icon from '../components/Icon';
import { DateInput, Select, Switch, TextInput, type Choice } from '../components/inputs';
import MultiSelect from '../components/MultiSelect';
import RichText from '../components/RichText';
import { FormHeader } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { GUIDE, linkKind, listOf, normalizeUrl, plainText, youtubeThumb, type GuideFile, type GuideLink, type LinkKind } from '../data/guide';
import type { IconName } from '../data/icons';
import type { FormProps, Row } from '../types';
import { FormSection, Problem, useRecord } from './FormKit';

const MAX_MB = 10;
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
const KINDS: { value: string; label: string; icon: IconName; hint: string }[] = [
  { value: 'PENGUMUMAN', label: 'Pengumuman', icon: 'bullhorn-outline', hint: 'Informasi atau berita untuk OPD' },
  { value: 'PANDUAN', label: 'Panduan', icon: 'book-open-page-variant', hint: 'Petunjuk pemakaian aplikasi' },
];
const PRIORITY = [{ value: 'NORMAL', label: 'Normal' }, { value: 'PENTING', label: 'Penting' }, { value: 'MENDESAK', label: 'Mendesak' }];
const LINKS: Record<LinkKind, { icon: IconName; color: string; label: string; add: string; hover: string }> = {
  YOUTUBE: { icon: 'youtube', color: 'text-red-600', label: 'Video YouTube', add: 'Tambah Video YouTube', hover: 'hover:border-red-300 hover:text-red-600' },
  DRIVE: { icon: 'google-drive', color: 'text-emerald-600', label: 'Google Drive', add: 'Tambah Google Drive', hover: 'hover:border-emerald-300 hover:text-emerald-600' },
  TAUTAN: { icon: 'link-variant', color: 'text-slate-500', label: 'Tautan', add: 'Tambah Tautan Lain', hover: 'hover:border-primary-300 hover:text-primary-600' },
};
const NEW = { jenis: 'PENGUMUMAN', judul: '', ringkasan: '', isi: '', kategori: '', prioritas: 'NORMAL', disematkan: false, semuaInstansi: true, tglMulai: '', tglSelesai: '', listInstansi: [] as string[], listLampiran: [] as GuideFile[], listTautan: [] as GuideLink[] };

function OptionCard({ icon, title, hint, active, onClick }: { icon: IconName; title: string; hint: string; active: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${active ? 'border-primary-400 bg-primary-50/50 dark:border-primary-600 dark:bg-primary-950/30' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'}`}><Icon name={icon} size="2xl" className={active ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400'} /><span className="min-w-0"><span className="block font-semibold text-slate-800 dark:text-slate-100">{title}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span></span></button>;
}

export default function PanduanForm({ id, onBack, onSaved }: FormProps & { onSaved: () => void }) {
  const [values, setValues] = useState(NEW);
  const [offices, setOffices] = useState<Choice[]>([]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState('');
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const change = (patch: Partial<typeof NEW>) => setValues(current => ({ ...current, ...patch }));
  useEffect(() => { lookupRows('/instansi').then(rows => setOffices(rows.map(row => ({ value: String(row.kode), label: String(row.nama ?? row.kode) }))), toastError); }, []);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${GUIDE}/${encodeURIComponent(recordId)}`);
    const text = (key: string) => String(row[key] || '');
    setValues({
      jenis: text('jenis') || NEW.jenis, judul: text('judul'), ringkasan: text('ringkasan'), isi: text('isi'), kategori: text('kategori'), prioritas: text('prioritas') || NEW.prioritas, disematkan: !!row.disematkan, semuaInstansi: !!row.semuaInstansi,
      tglMulai: text('tglMulai').slice(0, 10), tglSelesai: text('tglSelesai').slice(0, 10), listInstansi: listOf<Row>(row.listInstansi).map(item => String(item.kodeInstansi)), listLampiran: listOf<GuideFile>(row.listLampiran), listTautan: listOf<GuideLink>(row.listTautan).map(link => ({ ...link, judul: link.judul || '' })),
    });
  });

  const excerpt = values.ringkasan ? '' : plainText(values.isi).slice(0, 200);
  const emptyLink = values.listTautan.some(link => !link.url.trim());
  const noOffice = !values.semuaInstansi && !values.listInstansi.length;
  const setLink = (index: number, patch: Partial<GuideLink>) => change({ listTautan: values.listTautan.map((link, position) => position === index ? { ...link, ...patch } : link) });
  const upload = async (files: FileList | null) => {
    if (!files?.length || uploading) return;
    const allowed = [...files].filter(file => {
      const problem = !ACCEPT.split(',').includes(`.${file.name.split('.').pop()?.toLowerCase()}`) ? 'Tipe file tidak didukung' : file.size > MAX_MB * 1024 * 1024 ? `Ukuran file melebihi batas maksimum ${MAX_MB} MB` : '';
      if (problem) toast(`${file.name}: ${problem}`, 'error');
      return !problem;
    });
    setUploading(true);
    try {
      for (const file of allowed) {
        const result = await uploadLampiran(GUIDE, file, MAX_MB);
        const item: GuideFile = { namaBerkas: String(result.filename || file.name), pathBerkas: String(result.lampiran), tipeBerkas: String(result.filetype || file.type), ukuran: Number(result.filesize ?? file.size) };
        setValues(current => ({ ...current, listLampiran: [...current.listLampiran, item] }));
      }
    } catch (error) { toastError(error); } finally { setUploading(false); }
  };
  const save = async (status: 'DRAFT' | 'TERBIT') => {
    setTried(true);
    if (!values.judul.trim() || noOffice || emptyLink) return toast('Lengkapi isian yang ditandai', 'error');
    setSaving(status);
    try {
      await adminApi({ path: id ? `${GUIDE}/${encodeURIComponent(id)}` : GUIDE, method: id ? 'PUT' : 'POST', payload: { ...values, status } });
      toast(status === 'TERBIT' ? 'Berhasil diterbitkan' : 'Tersimpan sebagai draft');
      onSaved();
    } catch (error) { toastError(error); } finally { setSaving(''); }
  };
  const busy = !!saving || uploading;
  const drop = (event: DragEvent) => { event.preventDefault(); void upload(event.dataTransfer.files); };

  return (
    <div className="mx-auto w-full max-w-5xl pb-10">
      <FormHeader title={id ? 'Ubah Panduan' : 'Tulis Panduan Baru'} description="Isi teks, lampirkan berkas, dan sertakan tautan video atau Google Drive bila ada." onBack={onBack} />
      {failure ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">{failure}</div>
        : loading ? <div role="status" aria-label="Memuat" className="space-y-5">{[1, 2, 3].map(item => <div key={item} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />)}</div> : (
        <form className="space-y-5" onSubmit={event => { event.preventDefault(); void save('TERBIT'); }}>
          <FormSection id="panduan-judul" icon="text-box-outline" title="Jenis & Judul" description="Judul inilah yang terbaca pertama kali oleh pegawai.">
            <div className="mb-5 grid gap-3 sm:grid-cols-2">{KINDS.map(kind => <OptionCard key={kind.value} icon={kind.icon} title={kind.label} hint={kind.hint} active={values.jenis === kind.value} onClick={() => change({ jenis: kind.value })} />)}</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><TextInput label="Judul" required value={values.judul} placeholder="Contoh: Petunjuk Presensi lewat Aplikasi Android" onChange={judul => change({ judul })} />{tried && !values.judul.trim() && <Problem>Judul wajib diisi</Problem>}</div>
              <TextInput label="Kategori (opsional)" value={values.kategori} placeholder="Contoh: Presensi, TPP, Kepegawaian" onChange={kategori => change({ kategori })} />
              <Select label="Prioritas" value={values.prioritas} options={PRIORITY} clearable={false} onChange={prioritas => change({ prioritas })} />
              <Switch className="sm:col-span-2" label="Sematkan di urutan teratas" hint="Dipakai untuk informasi yang harus terbaca lebih dulu." checked={values.disematkan} onChange={disematkan => change({ disematkan })} />
            </div>
          </FormSection>
          <FormSection id="panduan-teks" icon="format-text" tone="violet" title="Isi" description="Boleh memakai tebal, miring, daftar, dan tautan.">
            <RichText value={values.isi} onChange={isi => change({ isi })} />
            <div className="mt-4"><TextInput label="Ringkasan (opsional)" value={values.ringkasan} placeholder="Satu kalimat yang tampil di kartu daftar" onChange={ringkasan => change({ ringkasan })} />{excerpt && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400"><Icon name="information-outline" size="sm" /> Bila dikosongkan, dipakai potongan awal isi: <span className="italic">"{excerpt}"</span></p>}</div>
          </FormSection>
          <FormSection id="panduan-tautan" icon="play-circle-outline" tone="red" title="Video & Tautan" description="Tempel alamatnya; jenis tautan dikenali otomatis. Video YouTube langsung bisa diputar di halaman baca.">
            <div className="space-y-3">
              {values.listTautan.map((link, index) => {
                const look = LINKS[link.jenis] || LINKS.TAUTAN;
                const thumb = youtubeThumb(link.url);
                return (
                  <div key={index} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"><div className="flex items-start gap-3">
                    {thumb ? <img src={thumb} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-900/50"><Icon name={look.icon} size="2xl" className={look.color} /></span>}
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2"><TextInput label="Alamat tautan" value={link.url} placeholder="https://..." onChange={url => setLink(index, { url })} onBlur={() => { const url = normalizeUrl(link.url); setLink(index, { url, jenis: url ? linkKind(url) : link.jenis }); }} /><TextInput label="Judul (opsional)" value={link.judul} placeholder={look.label} onChange={judul => setLink(index, { judul })} /></div>
                    <button type="button" title="Hapus tautan" aria-label="Hapus tautan" onClick={() => change({ listTautan: values.listTautan.filter((_, position) => position !== index) })} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/30"><Icon name="delete-outline" size="lg" /></button>
                  </div></div>
                );
              })}
              <div className="flex flex-wrap gap-2">{(Object.keys(LINKS) as LinkKind[]).map(jenis => <button key={jenis} type="button" onClick={() => change({ listTautan: [...values.listTautan, { jenis, judul: '', url: '' }] })} className={`inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 transition dark:border-slate-600 dark:text-slate-300 ${LINKS[jenis].hover}`}><Icon name={LINKS[jenis].icon} className={jenis === 'TAUTAN' ? '' : LINKS[jenis].color} /> {LINKS[jenis].add}</button>)}</div>
            </div>
            {tried && emptyLink && <Problem>Ada tautan yang alamatnya masih kosong</Problem>}
          </FormSection>
          <FormSection id="panduan-lampiran" icon="paperclip" tone="amber" title="Lampiran" description={`PDF, gambar, atau dokumen kantor. Maksimal ${MAX_MB} MB per berkas.`}>
            {values.listLampiran.length > 0 && <div className="mb-4"><GuideFiles files={values.listLampiran} onRemove={index => change({ listLampiran: values.listLampiran.filter((_, position) => position !== index) })} /></div>}
            <input ref={inputRef} type="file" multiple accept={ACCEPT} aria-label="Berkas lampiran" className="hidden" onChange={event => { void upload(event.target.files); event.target.value = ''; }} />
            <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} onDragOver={event => event.preventDefault()} onDrop={drop} className="flex w-full flex-col items-center rounded-lg border-2 border-dashed border-slate-300 p-4 text-center transition hover:border-primary-400 disabled:opacity-60 dark:border-slate-600"><Icon name={uploading ? 'loading' : 'cloud-upload-outline'} size={30} className="text-slate-400" /><span className="mt-2 text-sm text-slate-600 dark:text-slate-400">{uploading ? 'Mengunggah...' : 'Pilih atau seret berkas ke sini'}</span></button>
          </FormSection>
          <FormSection id="panduan-tujuan" icon="office-building-outline" tone="emerald" title="Ditujukan Kepada" description="Menentukan OPD mana yang bisa membaca informasi ini." bad={tried && noOffice}>
            <div className="grid gap-3 sm:grid-cols-2"><OptionCard icon="earth" title="Semua OPD" hint="Terbaca seluruh instansi" active={values.semuaInstansi} onClick={() => change({ semuaInstansi: true })} /><OptionCard icon="office-building-marker-outline" title="OPD Tertentu" hint="Pilih instansi tujuannya" active={!values.semuaInstansi} onClick={() => change({ semuaInstansi: false })} /></div>
            {!values.semuaInstansi && <div className="mt-4"><MultiSelect label="Instansi Tujuan" required placeholder="Pilih satu atau beberapa instansi" options={offices} value={values.listInstansi} onChange={listInstansi => change({ listInstansi })} />{tried && noOffice && <Problem>Pilih minimal satu instansi</Problem>}</div>}
          </FormSection>
          <FormSection id="panduan-tayang" icon="calendar-range-outline" tone="sky" title="Masa Tayang" description="Kosongkan keduanya bila informasi ini berlaku terus-menerus.">
            <div className="grid gap-4 sm:grid-cols-2"><DateInput label="Mulai Tayang" value={values.tglMulai} onChange={tglMulai => change({ tglMulai })} /><DateInput label="Selesai Tayang" min={values.tglMulai} value={values.tglSelesai} onChange={tglSelesai => change({ tglSelesai })} /></div>
          </FormSection>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={onBack} className="min-h-11 rounded-xl px-5 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Batal</button>
            <button type="button" disabled={busy} onClick={() => void save('DRAFT')} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"><Icon name={saving === 'DRAFT' ? 'loading' : 'content-save-outline'} size="lg" /> Simpan Draft</button>
            <button type="submit" disabled={busy} className="flex min-h-11 items-center gap-2 rounded-xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"><Icon name={saving === 'TERBIT' ? 'loading' : 'send-outline'} size="lg" /> {saving ? 'Menyimpan...' : 'Terbitkan'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
