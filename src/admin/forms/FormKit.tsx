import { useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage, readRow, uploadLampiran } from '../lib/api';
import { PreviewModal } from '../components/Attachment';
import Icon from '../components/Icon';
import PegawaiModal, { instansiOf, jabatanOf, nipOf } from '../components/PegawaiModal';
import { Button } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { formatDate } from '../lib/format';
import type { IconName } from '../data/icons';
import type { Row } from '../types';

export const TONES = {
  primary: 'bg-primary-50 text-primary-600 dark:bg-primary-950/50 dark:text-primary-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300',
  red: 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300',
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300',
};
const DROP = 'border-slate-300 bg-slate-50/60 hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-600 dark:bg-slate-900/30 dark:hover:border-primary-600';
const DROP_BAD = 'border-rose-300 bg-rose-50/50 dark:border-rose-700 dark:bg-rose-950/20';
const MAX_MB = 1;

export const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
export const nowTime = () => new Date().toTimeString().slice(0, 5);
export const datePart = (value: unknown, fallback = '') => String(value || '').slice(0, 10) || fallback;
export const timePart = (value: unknown, fallback = '') => String(value || '').slice(11, 16) || fallback;
/** Tanggal ringkas pada kartu ringkasan, mis. "5 Mar 2026". */
export const shortDate = (value: string) => value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`)) : '-';
export const readPerson = async (id: unknown): Promise<Row[]> => id ? [await readRow(`/pegawai/${String(id)}`)] : [];

export function FormSection({ id, icon, tone = 'primary', title, description, bad, tools, children }: { id: string; icon: IconName; tone?: keyof typeof TONES; title: ReactNode; description: string; bad?: boolean; tools?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-24 rounded-2xl border bg-white p-4 shadow-sm transition-colors dark:bg-slate-800 sm:p-6 ${bad ? 'border-rose-300 ring-2 ring-rose-100 dark:border-rose-700 dark:ring-rose-900/30' : 'border-slate-200 dark:border-slate-700'}`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}><Icon name={icon} size="xl" /></span>
          <div><h2 className="font-bold text-slate-900 dark:text-white">{title}</h2><p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p></div>
        </div>
        {tools}
      </div>
      {children}
    </section>
  );
}

export const Problem = ({ children }: { children: ReactNode }) => <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-600"><Icon name="alert-circle-outline" /> {children}</p>;
export const Note = ({ children }: { children: ReactNode }) => <p className="mt-3 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400"><Icon name="information-outline" className="mt-0.5" /> {children}</p>;

/** Kartu pilih pegawai; saat menambah data boleh beberapa pegawai sekaligus. */
export function PeopleSection({ people, onChange, multiple, removable = multiple, tried, description, note }: { people: Row[]; onChange: (people: Row[]) => void; multiple: boolean; removable?: boolean; tried: boolean; description: string; note?: string }) {
  const [open, setOpen] = useState(false);
  const missing = tried && !people.length;
  return (
    <FormSection id="bagian-pegawai" icon="account-search-outline" bad={missing} description={description}
      title={<>Pilih Pegawai {people.length > 1 && <span className="ml-2 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-bold text-primary-700 dark:bg-primary-950/60 dark:text-primary-300">{people.length}</span>}</>}
      tools={people.length > 0 && <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-primary-300 hover:text-primary-600 dark:border-slate-600 dark:text-slate-300"><Icon name={multiple ? 'account-multiple-plus-outline' : 'swap-horizontal'} /> {multiple ? 'Tambah Pegawai' : 'Ganti Pegawai'}</button>}>
      {people.length ? <>
        <div className="space-y-3">{people.map(person => (
          <div key={String(person.id)} className="flex flex-col gap-4 rounded-2xl border border-primary-100 bg-primary-50/50 p-4 dark:border-primary-900/50 dark:bg-primary-950/20 sm:flex-row sm:items-center">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-sm font-bold text-white shadow-sm shadow-primary-600/20">{String(person.nama || 'PG').split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('')}</div>
            <div className="min-w-0 flex-1"><p className="truncate font-bold text-slate-900 dark:text-white">{String(person.nama || '-')}</p><p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">NIP {nipOf(person)}</p></div>
            <div className="grid gap-3 border-t border-primary-100 pt-3 text-sm dark:border-primary-900/50 sm:w-1/2 sm:grid-cols-2 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              {([['Jabatan', jabatanOf(person)], ['Instansi', instansiOf(person)]] as const).map(([label, value]) => <div key={label} className="min-w-0"><span className="block text-xs text-slate-500">{label}</span><span title={value} className="mt-0.5 block truncate font-medium text-slate-700 dark:text-slate-200">{value}</span></div>)}
            </div>
            {removable && <button type="button" title="Hapus dari daftar" aria-label={`Hapus ${person.nama} dari daftar`} onClick={() => onChange(people.filter(item => item.id !== person.id))} className="flex h-9 w-9 shrink-0 items-center justify-center self-start rounded-lg text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 sm:self-center"><Icon name="close" size="lg" /></button>}
          </div>
        ))}</div>
        {people.length > 1 && note && <Note>{note}</Note>}
      </> : (
        <button type="button" onClick={() => setOpen(true)} className={`group flex min-h-28 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 text-center transition ${missing ? DROP_BAD : DROP}`}>
          <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-primary-600 shadow-sm transition group-hover:scale-105 dark:bg-slate-800"><Icon name="magnify" size="lg" /></span>
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Cari dan pilih pegawai{multiple && ' (bisa lebih dari satu)'}</span>
          <span className="mt-1 text-xs text-slate-500">Cari berdasarkan NIP, nama, jabatan, atau instansi</span>
        </button>
      )}
      {missing && <Problem>Pegawai wajib dipilih</Problem>}
      <PegawaiModal open={open} multiple={multiple} selectedIds={people.map(person => String(person.id))} onSelect={rows => onChange(multiple ? [...people, ...rows] : rows)} onClose={() => setOpen(false)} />
    </FormSection>
  );
}

export function NoteField({ id, label = 'Keterangan', placeholder, value, onChange }: { id: string; label?: string; placeholder: string; value: string; onChange: (value: string) => void }) {
  return <div className="mt-5"><label htmlFor={id} className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label><textarea id={id} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} className="input-base min-h-28 resize-y" /></div>;
}

export type Upload = { lampiran: string; lampiranType: string; filename: string; filesize: number; filetype: string };
export const NO_UPLOAD: Upload = { lampiran: '', lampiranType: '', filename: '', filesize: 0, filetype: '' };
export const readUpload = (row: Row): Upload => ({ lampiran: String(row.lampiran || ''), lampiranType: String(row.lampiranType || ''), filename: String(row.filename || ''), filesize: Number(row.filesize || 0), filetype: String(row.filetype || '') });

export function LampiranField({ endpoint, value, onChange, tried, busy, onBusy }: { endpoint: string; value: Upload; onChange: (value: Upload) => void; tried: boolean; busy: boolean; onBusy: (busy: boolean) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const take = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return toast(`Ukuran berkas melebihi ${MAX_MB} MB`, 'error');
    onBusy(true);
    try {
      const result = await uploadLampiran(endpoint, file, MAX_MB);
      onChange({ lampiran: String(result.lampiran), lampiranType: String(result.lampiranType || ''), filename: String(result.filename || file.name), filesize: Number(result.filesize || file.size), filetype: String(result.filetype || result.lampiranType || '') });
      toast('Lampiran berhasil diunggah');
    } catch (error) { toastError(error); } finally { onBusy(false); }
  };
  const missing = tried && !value.lampiran;
  return (
    <div id="bagian-lampiran" className="mt-5 scroll-mt-24">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-1"><span className="text-sm font-medium text-slate-700 dark:text-slate-300">Lampiran / Bukti <span className="ml-0.5 text-rose-500" aria-hidden="true">*</span></span><span className="text-xs text-slate-500">Wajib</span></div>
      <input ref={inputRef} type="file" aria-label="Berkas lampiran" className="hidden" accept=".jpg,.jpeg,.png,.pdf" onChange={event => { void take(event.target.files?.[0]); event.target.value = ''; }} />
      {value.lampiran ? (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/30 sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-primary-600 shadow-sm dark:bg-slate-800"><Icon name="file-check-outline" size="xl" /></span>
          <div className="min-w-0 flex-1"><button type="button" onClick={() => setPreview(true)} className="block max-w-full truncate text-left text-sm font-semibold text-primary-600 hover:underline dark:text-primary-400">{value.filename || 'Lihat lampiran tersimpan'}</button><span className="text-xs text-slate-500">Lampiran siap disertakan</span></div>
          <div className="flex gap-2"><Button size="sm" variant="outline" icon="swap-horizontal" loading={busy} className="flex-1 sm:flex-none" onClick={() => inputRef.current?.click()}>Ganti</Button><Button size="sm" variant="ghost" color="danger" icon="delete-outline" className="flex-1 sm:flex-none" onClick={() => onChange(NO_UPLOAD)}>Hapus</Button></div>
        </div>
      ) : <>
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={`flex min-h-24 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 text-center transition disabled:opacity-60 ${missing ? DROP_BAD : DROP}`}>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><Icon name={busy ? 'loading' : 'cloud-upload-outline'} size="lg" className="text-primary-600" /> {busy ? 'Mengunggah...' : 'Pilih berkas lampiran'}</span>
          <span className="mt-1 text-xs text-slate-500">JPG, PNG, atau PDF · Maksimal {MAX_MB} MB</span>
        </button>
        {missing && <p className="mt-2 text-sm text-rose-600">Lampiran wajib diunggah</p>}
      </>}
      <PreviewModal target={preview ? { value: value.lampiran, title: value.filename || 'Lampiran' } : null} onClose={() => setPreview(false)} />
    </div>
  );
}

/* ── Ringkasan dan tombol simpan ────────────────────────────────────── */

export function SummaryItem({ label, first, children }: { label: string; first?: boolean; children: ReactNode }) {
  return <div className={first ? '' : 'border-t border-slate-100 pt-4 dark:border-slate-700'}><dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 break-words font-semibold text-slate-800 dark:text-slate-100">{children}</dd></div>;
}
export function PeopleSummary({ people }: { people: Row[] }) {
  return <SummaryItem first label="Pegawai">{people.length > 1 ? `${people.length} pegawai` : String(people[0]?.nama || '-')}{people.length > 0 && <span className={`mt-0.5 block text-xs font-normal text-slate-500 ${people.length > 1 ? '' : 'font-mono'}`}>{people.length > 1 ? people.map(person => person.nama).filter(Boolean).join(', ') : nipOf(people[0])}</span>}</SummaryItem>;
}
export function LampiranSummary({ available }: { available: boolean }) {
  return <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-700"><dt className="text-slate-500">Lampiran</dt><dd className={`flex items-center gap-1 font-medium ${available ? 'text-emerald-600' : 'text-slate-400'}`}><Icon name={available ? 'check-circle-outline' : 'minus-circle-outline'} /> {available ? 'Tersedia' : 'Tidak ada'}</dd></div>;
}

type LayoutProps = { loading: boolean; failure?: string; ready: boolean; readyTexts: [title: string, text: string]; missingTexts?: [title: string, text: string]; status?: ReactNode; saving: boolean; busy?: boolean; saveLabel: string; summaryTitle?: string; summaryIcon?: IconName; summaryNote?: string; summary: ReactNode; onSubmit: () => void; onBack: () => void; children: ReactNode };

/** Tata letak formulir: isian di kiri, ringkasan menempel di kanan, bilah tombol di bawah pada ponsel. */
export function FormLayout({ loading, failure, ready, readyTexts, missingTexts = ['Data belum lengkap', 'Lengkapi field bertanda wajib.'], status, saving, busy, saveLabel, summaryTitle = 'Ringkasan', summaryIcon = 'clipboard-check-outline', summaryNote = 'Periksa kembali sebelum menyimpan.', summary, onSubmit, onBack, children }: LayoutProps) {
  const skeleton = 'animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800';
  if (failure) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{failure}</div>;
  if (loading) return <div role="status" aria-label="Memuat" className="grid gap-6 lg:grid-cols-3"><div className="space-y-5 lg:col-span-2"><div className={`h-48 ${skeleton}`} /><div className={`h-48 ${skeleton}`} /></div><div className={`hidden h-80 lg:block ${skeleton}`} /></div>;
  const [title, text] = ready ? readyTexts : missingTexts;
  const label = saving ? 'Menyimpan...' : saveLabel;
  const icon = saving ? 'loading' : 'content-save-outline';
  return (
    <form onSubmit={event => { event.preventDefault(); onSubmit(); }} className="grid grid-cols-1 items-start gap-6 pb-24 lg:grid-cols-3 lg:pb-0">
      <div className="min-w-0 space-y-5 lg:col-span-2">{children}</div>
      <aside className="sticky top-24 hidden lg:block">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700"><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900 dark:text-white">{summaryTitle}</h2><Icon name={summaryIcon} size="xl" className="text-primary-600" /></div><p className="mt-1 text-xs text-slate-500">{summaryNote}</p></div>
          <div className="p-5">
            {status || <div className={`mb-5 flex items-center gap-3 rounded-xl p-3 ${ready ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300'}`}><Icon name={ready ? 'check-circle-outline' : 'progress-alert'} size="xl" /><div><p className="text-sm font-semibold">{title}</p><p className="text-xs opacity-80">{text}</p></div></div>}
            {summary}
            <div className="mt-6 space-y-2.5">
              <button type="submit" disabled={saving || busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-primary-600/20 transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"><Icon name={icon} size="lg" /> {label}</button>
              <button type="button" onClick={onBack} className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Batal</button>
            </div>
          </div>
        </section>
      </aside>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 lg:hidden">
        <div className="mx-auto flex max-w-[1440px] gap-2">
          <button type="button" aria-label="Batal" onClick={onBack} className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"><Icon name="close" /><span className="hidden sm:inline">Batal</span></button>
          <button type="submit" disabled={saving || busy} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-60"><Icon name={icon} size="lg" /> {label}</button>
        </div>
      </div>
    </form>
  );
}

/** Muat data yang diubah satu kali; pesan gagal tampil di badan formulir. */
export function useRecord(id: string | null, load: (id: string) => Promise<void>) {
  const [loading, setLoading] = useState(!!id);
  const [failure, setFailure] = useState('');
  const loadRef = useRef(load);
  useEffect(() => {
    if (!id) return;
    let active = true;
    loadRef.current(id).catch(error => { if (active) setFailure(errorMessage(error, 'Data gagal dimuat.')); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  return { loading, failure };
}

/** Simpan satu data untuk tiap pegawai; kembalikan jumlah yang tersimpan. */
export async function savePerPerson(people: Row[], noun: string, save: (idPegawai: unknown) => Promise<unknown>): Promise<number> {
  const failed: string[] = [];
  let reason = '';
  for (const person of people) {
    try { await save(person.id); } catch (error) { failed.push(String(person.nama || person.nip || person.id)); reason = errorMessage(error); }
  }
  const saved = people.length - failed.length;
  if (failed.length) toast(`${saved} ${noun} tersimpan, ${failed.length} gagal (${failed.join(', ')}): ${reason}`, saved ? 'warning' : 'error');
  else toast(people.length > 1 ? `${saved} ${noun} berhasil disimpan` : 'Data Berhasil Disimpan');
  return saved;
}

export const displayMoment = (date: string, time: string) => `${formatDate(date) ? shortDate(date) : '-'}${time ? ` · ${time}` : ''}`;
