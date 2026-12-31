import { useState, type ReactNode } from 'react';
import Icon from '../components/Icon';
import { Autocomplete, TextInput } from '../components/inputs';
import LookupModal from '../components/LookupModal';
import PegawaiModal from '../components/PegawaiModal';
import { Button, Modal } from '../components/ui';
import { toast } from '../lib/feedback';
import { BULAN } from '../lib/format';
import type { IconName } from '../data/icons';
import { useScope } from '../lib/session';
import type { Row } from '../types';
import { shiftChoices } from './RosterPage';

export type Mode = 'Harian' | 'Mingguan';
type Shift = { id: unknown; nama: string };
type Plan = { entitas: { id: unknown; nama: unknown }; listHari: { tanggal: number; jenisRoster: Shift }[] };
export type RosterPlan = { idLokasi: string; mode: Mode; list: Plan[] };

const MODES: [Mode, IconName][] = [['Harian', 'repeat'], ['Mingguan', 'calendar-week-outline']];
const WEEK = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const PLACE_COLUMNS = { own: [{ key: 'namaLokasi', title: 'Nama Lokasi' }, { key: 'latitude', title: 'Latitude' }, { key: 'longitude', title: 'Longitude' }], all: [{ key: 'kode', title: 'Kode' }, { key: 'nama', title: 'Nama Lokasi' }, { key: 'alamat', title: 'Alamat' }, { key: 'latitude', title: 'Latitude' }, { key: 'longitude', title: 'Longitude' }] };
const removeButton = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40';
const addButton = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary-50 px-2.5 text-xs font-semibold text-primary-700 transition hover:bg-primary-100 dark:bg-primary-950/40 dark:text-primary-300 dark:hover:bg-primary-950/70';

type Props = { year: number; month: number; kodeInstansi: string; shifts: Row[]; onSave: (plan: RosterPlan) => Promise<void>; onClose: () => void };

/** Susun pola shift satu bulan untuk beberapa pegawai, periksa simulasinya, lalu simpan. */
export default function GenerateShift({ year, month, kodeInstansi, shifts, onSave, onClose }: Props) {
  const { locked } = useScope();
  const [mode, setMode] = useState<Mode>('Harian');
  const [place, setPlace] = useState({ id: '', nama: '' });
  const [daily, setDaily] = useState<string[]>(['']);
  const [weekly, setWeekly] = useState<string[]>(() => WEEK.map(() => ''));
  const [people, setPeople] = useState<Row[]>([]);
  const [result, setResult] = useState<Plan[]>([]);
  const [picking, setPicking] = useState<'' | 'lokasi' | 'pegawai'>('');
  const [saving, setSaving] = useState(false);
  const options = shiftChoices(shifts);
  const days = Array.from({ length: new Date(year, month, 0).getDate() }, (_, index) => index + 1);
  const template = mode === 'Harian' ? daily : weekly;
  const complete = template.length > 0 && template.every(Boolean) && people.length > 0;
  /** Setiap perubahan masukan membatalkan simulasi sebelumnya. */
  const edit = (action: () => void) => { action(); setResult([]); };

  const simulate = () => {
    if (!people.length) return toast('Tambahkan pegawai terlebih dahulu', 'warning');
    if (!template.length) return toast('Tambahkan template shift terlebih dahulu', 'warning');
    const pattern = template.map(id => shifts.find(row => String(row.id) === id)).filter(Boolean) as Row[];
    if (pattern.length < template.length) return toast(mode === 'Harian' ? 'Lengkapi jenis shift pada seluruh baris template' : 'Lengkapi jenis shift pada seluruh hari', 'warning');
    const shiftList = pattern.map((row): Shift => ({ id: row.id, nama: String(row.nama || row.label || row.kode || '') }));
    setResult(people.map((person, offset) => ({
      entitas: { id: person.id, nama: person.nama },
      // Pola harian digeser satu urutan untuk tiap pegawai berikutnya.
      listHari: days.map(day => ({ tanggal: day, jenisRoster: mode === 'Harian' ? shiftList[(day - 1 + offset) % shiftList.length] : shiftList[new Date(year, month - 1, day).getDay()] })),
    })));
  };
  const save = async () => { setSaving(true); await onSave({ idLokasi: place.id, mode, list: result }); setSaving(false); };
  const steps: [string, boolean, boolean][] = [['Pengaturan', !!place.id, true], ['Susun Shift', complete, false], ['Pratinjau', result.length > 0, false]];

  return (
    <Modal open persistent size="full" title="Generate Shift Individu" onClose={onClose} footer={<div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
      <Button variant="ghost" color="secondary" disabled={saving} onClick={onClose}>Batal</Button>
      <Button variant="outline" icon="play-circle-outline" disabled={saving || !complete} onClick={simulate}>{result.length ? 'Simulasi Ulang' : 'Simulasi'}</Button>
      <Button icon="content-save-outline" loading={saving} disabled={!result.length || !place.id} onClick={() => void save()}>Simpan Shift</Button>
    </div>}>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-primary-100 bg-primary-50/70 p-4 dark:border-primary-900/60 dark:bg-primary-950/25 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-primary-300"><Icon name="calendar-sync-outline" size="xl" /></span><div><p className="text-sm font-semibold text-slate-900 dark:text-white">Susun pola, pilih pegawai, lalu periksa hasilnya.</p><p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">Shift akan dibuat untuk satu bulan penuh. Perubahan baru dikirim setelah Anda menekan Simpan.</p></div></div>
          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-primary-700 shadow-sm dark:bg-slate-800 dark:text-primary-300"><Icon name="calendar-month-outline" size="sm" /> {BULAN[month - 1]} {year}</span>
        </div>
        <ol aria-label="Tahapan generate shift" className="grid grid-cols-3 gap-2">{steps.map(([label, done, current], index) => <li key={label} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold ${done ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300' : current ? 'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-900 dark:bg-primary-950/30 dark:text-primary-300' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`}><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-current/10">{done ? '✓' : index + 1}</span><span className="truncate">{label}</span></li>)}</ol>

        <Card title="1. Pengaturan Generate">
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-12">
            <fieldset className="xl:col-span-4"><legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Mode Generate</legend>
              <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-900/50">{MODES.map(([item, icon]) => <button key={item} type="button" aria-pressed={mode === item} onClick={() => { if (mode !== item) edit(() => setMode(item)); }} className={`flex min-h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition ${mode === item ? 'bg-white text-primary-700 shadow-sm dark:bg-slate-700 dark:text-primary-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}><Icon name={icon} /> {item}</button>)}</div>
              <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{mode === 'Harian' ? 'Pola urutan shift diulang dan digeser untuk setiap pegawai.' : 'Satu shift ditentukan untuk setiap hari Minggu sampai Sabtu.'}</p>
            </fieldset>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300 xl:col-span-4">Lokasi <span className="text-red-500">*</span>
              <button type="button" onClick={() => setPicking('lokasi')} className="input-base mt-2 flex min-h-[42px] w-full items-center justify-between gap-2 text-left"><span className="flex min-w-0 items-center gap-2"><Icon name="map-marker-outline" size="lg" className="shrink-0 text-primary-500" /><span className={`truncate ${place.nama ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}`}>{place.nama || 'Pilih Lokasi'}</span></span><Icon name={place.nama ? 'check-circle' : 'magnify'} size="lg" className={`shrink-0 ${place.nama ? 'text-emerald-500' : 'text-slate-400'}`} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 md:col-span-2 xl:col-span-4"><TextInput label="Bulan" disabled value={BULAN[month - 1]} onChange={() => undefined} /><TextInput label="Tahun" disabled value={String(year)} onChange={() => undefined} /></div>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Card title="2. Template Shift" text={mode === 'Harian' ? `${daily.length} urutan shift` : 'Atur pola satu minggu'} tools={mode === 'Harian' && <button type="button" aria-label="Tambah Baris" onClick={() => edit(() => setDaily([...daily, '']))} className={addButton}><Icon name="plus" /><span className="hidden sm:inline">Tambah Shift</span></button>}>
            <div className="max-h-[22rem] overflow-y-auto p-3 sm:p-4">
              {mode === 'Harian' ? <>
                {!daily.length && <Placeholder icon="calendar-plus-outline" title="Tambah shift pertama" text="Contoh: Pagi, Siang, Malam, Libur" onClick={() => edit(() => setDaily(['']))} />}
                <div className="space-y-2">{daily.map((value, index) => <div key={index} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-2 dark:border-slate-700/70 dark:bg-slate-900/20"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-500 shadow-sm dark:bg-slate-700 dark:text-slate-300">{index + 1}</span><div className="min-w-0 flex-1"><Autocomplete value={value} options={options} placeholder="Pilih Jenis Shift" onChange={next => edit(() => setDaily(daily.map((item, position) => position === index ? next : item)))} /></div><button type="button" aria-label={`Hapus shift ${index + 1}`} onClick={() => edit(() => setDaily(daily.filter((_, position) => position !== index)))} className={removeButton}><Icon name="close" size="lg" /></button></div>)}</div>
              </> : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{WEEK.map((name, index) => <div key={name} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 dark:border-slate-700/70 dark:bg-slate-900/20"><span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">{name}</span><Autocomplete value={weekly[index]} options={options} placeholder="Pilih Jenis Shift" onChange={next => edit(() => setWeekly(weekly.map((item, position) => position === index ? next : item)))} /></div>)}</div>}
            </div>
          </Card>
          <Card title="2. Pegawai" text={`${people.length} pegawai dipilih`} tools={<button type="button" aria-label="Tambah Pegawai" onClick={() => setPicking('pegawai')} className={addButton}><Icon name="account-plus-outline" /><span className="hidden sm:inline">Tambah Pegawai</span></button>}>
            <div className="max-h-[22rem] space-y-2 overflow-y-auto p-3 sm:p-4">
              {!people.length && <Placeholder icon="account-multiple-plus-outline" title="Pilih pegawai" text="Tambahkan satu atau beberapa pegawai ke dalam jadwal." onClick={() => setPicking('pegawai')} />}
              {people.map((person, index) => <div key={String(person.id)} className="flex items-center gap-3 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-700/70"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700 dark:bg-primary-950/50 dark:text-primary-300">{String(person.nama || '?').charAt(0).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{String(person.nama)}</p><p className="text-[11px] text-slate-400">Pegawai {index + 1}</p></div><button type="button" aria-label={`Hapus ${person.nama}`} onClick={() => edit(() => setPeople(people.filter(item => item !== person)))} className={removeButton}><Icon name="close" size="lg" /></button></div>)}
            </div>
          </Card>
        </div>

        <Card title="3. Hasil Simulasi" text={result.length ? 'Periksa pola sebelum menyimpan perubahan.' : 'Lengkapi template dan pegawai, kemudian tekan Simulasi.'} tools={result.length > 0 && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Icon name="check-circle-outline" size="sm" /> Siap disimpan</span>}>
          {result.length ? (
            <div className="overflow-x-auto"><table className="w-max min-w-full table-fixed text-xs">
              <thead><tr className="bg-slate-50 dark:bg-slate-800/50"><th className="sticky left-0 z-10 w-44 border-r border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:w-56">Pegawai</th>{days.map(day => <th key={day} className="w-14 border-r border-slate-200 px-2 py-2 text-center font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">{day}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">{result.map(plan => <tr key={String(plan.entitas.id)}><td className="sticky left-0 z-10 truncate border-r border-slate-200 bg-white px-3 py-2 font-medium dark:border-slate-700 dark:bg-slate-800">{String(plan.entitas.nama)}</td>{plan.listHari.map(day => <td key={day.tanggal} className="border-r border-slate-200 px-2 py-2 text-center dark:border-slate-700">{day.jenisRoster.nama.toUpperCase() === 'LIBUR' ? <span className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{day.jenisRoster.nama}</span> : day.jenisRoster.nama}</td>)}</tr>)}</tbody>
            </table></div>
          ) : <div className="flex flex-col items-center px-4 py-8 text-center sm:py-10"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-700/60"><Icon name="table-eye" size="2xl" /></span><p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Belum ada hasil simulasi</p><p className="mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">Pratinjau akan menampilkan shift setiap pegawai untuk seluruh tanggal pada bulan ini.</p></div>}
        </Card>
      </div>
      <PegawaiModal open={picking === 'pegawai'} multiple selectedIds={people.map(person => String(person.id))} onSelect={rows => edit(() => setPeople([...people, ...rows]))} onClose={() => setPicking('')} />
      <LookupModal open={picking === 'lokasi'} title="Pilih Lokasi" endpoint={locked ? '/instansi-lokasi' : '/lokasi'} params={locked ? { kodeInstansi } : {}} columns={locked ? PLACE_COLUMNS.own : PLACE_COLUMNS.all} searchPlaceholder={locked ? 'Cari lokasi instansi ini...' : 'Cari nama atau alamat lokasi...'} onSelect={row => setPlace({ id: String(row.idLokasi || row.id || ''), nama: String(row.namaLokasi || row.nama || '') })} onClose={() => setPicking('')} />
    </Modal>
  );
}

function Card({ title, text, tools, children }: { title: string; text?: string; tools?: ReactNode; children: ReactNode }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"><div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/20"><div><h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h3>{text && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{text}</p>}</div>{tools}</div>{children}</section>;
}
function Placeholder({ icon, title, text, onClick }: { icon: IconName; title: string; text: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex w-full flex-col items-center rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center transition hover:border-primary-300 hover:bg-primary-50/50 dark:border-slate-600 dark:hover:border-primary-800 dark:hover:bg-primary-950/20"><Icon name={icon} size="2xl" className="text-slate-400" /><span className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</span><span className="mt-1 text-xs text-slate-500">{text}</span></button>;
}
