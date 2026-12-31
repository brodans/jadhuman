import { useEffect, useState } from 'react';
import { adminApi, lookupRows, readRow } from '../lib/api';
import Icon from '../components/Icon';
import { Autocomplete, TextInput } from '../components/inputs';
import { FormHeader } from '../components/ui';
import { confirmAction, confirmDelete, toast, toastError } from '../lib/feedback';
import type { FormProps, Row } from '../types';
import { FormLayout, FormSection, scrollToSection, useRecord } from './FormKit';

const ENDPOINT = '/role-jam-kerja';
const DAYS = [
  { id: 1, nama: 'Senin', chip: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:ring-indigo-900' },
  { id: 2, nama: 'Selasa', chip: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900' },
  { id: 3, nama: 'Rabu', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900' },
  { id: 4, nama: 'Kamis', chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900' },
  { id: 5, nama: 'Jumat', chip: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900' },
  { id: 6, nama: 'Sabtu', chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900' },
  { id: 0, nama: 'Minggu', chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900' },
];
const time = (value: unknown) => String(value || '').slice(0, 5);
const range = (row: Row) => `${time(row.jamMasuk) || '--:--'} – ${time(row.jamPulang) || '--:--'}`;

export default function RoleJamKerjaForm({ id, onBack }: FormProps) {
  const [nama, setNama] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [schedule, setSchedule] = useState<Record<number, string>>({});
  const [hours, setHours] = useState<Row[]>([]);
  const [hoursLoading, setHoursLoading] = useState(true);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { lookupRows('/jam-kerja/all').then(setHours, toastError).finally(() => setHoursLoading(false)); }, []);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${ENDPOINT}/${encodeURIComponent(recordId)}`);
    setNama(String(row.nama || ''));
    setKeterangan(String(row.keterangan || ''));
    const details = Array.isArray(row.details) ? row.details as Row[] : [];
    setSchedule(Object.fromEntries(details.filter(item => item.idHari !== null && item.idHari !== undefined && item.idJamKerja).map(item => [Number(item.idHari), String(item.idJamKerja)])));
  });

  const hourOf = (day: number) => schedule[day] ? hours.find(row => String(row.id) === schedule[day]) : undefined;
  const filled = DAYS.filter(day => schedule[day.id]).length;
  const missing = tried && !nama.trim();
  const copyAll = async (day: number) => {
    if (await confirmAction('Salin ke semua hari?', `Jam kerja "${hourOf(day)?.nama || ''}" akan menimpa jadwal seluruh hari.`)) setSchedule(Object.fromEntries(DAYS.map(item => [item.id, schedule[day]])));
  };
  const clearAll = async () => {
    if (await confirmDelete(undefined, { title: 'Kosongkan jadwal?', text: 'Seluruh jam kerja pada tujuh hari akan dihapus dari form ini.', confirmText: 'Ya, Kosongkan' })) setSchedule({});
  };
  const submit = async () => {
    setTried(true);
    if (!nama.trim()) { toast('Nama role wajib diisi', 'warning'); return scrollToSection('bagian-role'); }
    setSaving(true);
    try {
      await adminApi({
        path: id ? `${ENDPOINT}/${encodeURIComponent(id)}` : ENDPOINT, method: id ? 'PUT' : 'POST',
        payload: { ...(id ? { id } : {}), nama: nama.trim(), keterangan: keterangan.trim() || null, details: DAYS.filter(day => schedule[day.id]).map(day => ({ idHari: day.id, idJamKerja: schedule[day.id] })) },
      });
      toast(id ? 'Data Berhasil Diperbarui' : 'Data Berhasil Disimpan');
      onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  return (
    <div>
      <FormHeader title={id ? 'Ubah Role Jam Kerja' : 'Tambah Role Jam Kerja'} description="Tentukan jam kerja yang berlaku untuk setiap hari dalam satu minggu." onBack={onBack} />
      <FormLayout loading={loading} failure={failure} ready={filled > 0} readyTexts={[`${filled} dari 7 hari terisi`, 'Hari lain dianggap bukan hari kerja.']} missingTexts={['0 dari 7 hari terisi', 'Belum ada hari yang dijadwalkan.']} saving={saving} saveLabel={id ? 'Simpan Perubahan' : 'Simpan Role'} summaryTitle="Ringkasan Jadwal" summaryIcon="calendar-check-outline" onSubmit={() => void submit()} onBack={onBack}
        summary={<dl className="space-y-2 text-sm">{DAYS.map(day => {
          const hour = hourOf(day.id);
          return <div key={day.id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 dark:border-slate-700"><dt className="shrink-0 text-slate-500 dark:text-slate-400">{day.nama}</dt><dd className="min-w-0 text-right">{hour ? <><span title={String(hour.nama)} className="block truncate font-medium text-slate-800 dark:text-slate-100">{String(hour.nama)}</span><span className="block font-mono text-xs text-slate-400">{range(hour)}</span></> : <span className="text-slate-300 dark:text-slate-600">—</span>}</dd></div>;
        })}</dl>}>
        <FormSection id="bagian-role" icon="account-clock-outline" title="Informasi Role" description="Nama role dipakai saat menetapkan jam kerja pegawai." bad={missing}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div><TextInput label="Nama Role" required value={nama} placeholder="Contoh: Shift Pagi" onChange={setNama} />{missing && <p className="mt-1 text-sm text-red-500">Nama role wajib diisi</p>}</div>
            <TextInput label="Keterangan" value={keterangan} placeholder="Keterangan role" onChange={setKeterangan} />
          </div>
        </FormSection>
        <FormSection id="bagian-jadwal" icon="calendar-clock" tone="emerald" title="Jadwal Jam Kerja Per Hari" description="Hari yang dibiarkan kosong dianggap bukan hari kerja."
          tools={<button type="button" disabled={!filled} onClick={() => void clearAll()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-300"><Icon name="delete-sweep-outline" /> Kosongkan Semua</button>}>
          <p className="mb-5 flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3 text-sm text-sky-800 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-300"><Icon name="information-outline" className="mt-0.5 shrink-0" /> Pilih jam kerja untuk setiap hari. Ikon salin pada kartu hari menerapkan jam kerja tersebut ke seluruh hari sekaligus.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">{DAYS.map(day => {
            const hour = hourOf(day.id);
            const chosen = !!schedule[day.id];
            const small = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition';
            return (
              <div key={day.id} className={`flex min-w-0 flex-col rounded-2xl border-2 p-4 transition-colors ${chosen ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/10' : 'border-dashed border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-900/20'}`}>
                <div className="mb-3 flex items-center justify-between gap-2"><span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${day.chip}`}>{day.nama}</span>{chosen && <div className="flex items-center gap-0.5"><button type="button" title="Salin ke Semua Hari" aria-label={`Salin ${day.nama} ke semua hari`} onClick={() => void copyAll(day.id)} className={`${small} hover:bg-primary-50 hover:text-primary-600 dark:hover:bg-primary-950/40`}><Icon name="content-copy" /></button><button type="button" title="Hapus" aria-label={`Hapus jadwal ${day.nama}`} onClick={() => setSchedule(current => ({ ...current, [day.id]: '' }))} className={`${small} hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40`}><Icon name="close" /></button></div>}</div>
                <Autocomplete value={schedule[day.id] || ''} disabled={hoursLoading} loading={hoursLoading} options={hours.map(row => ({ value: String(row.id), label: time(row.jamMasuk) ? `${row.nama} · ${time(row.jamMasuk)}–${time(row.jamPulang)}` : String(row.nama) }))} placeholder="Pilih jam kerja" onChange={value => setSchedule(current => ({ ...current, [day.id]: value }))} />
                <div className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${chosen ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-300' : 'text-slate-400'}`}><Icon name={chosen ? 'clock-check-outline' : 'clock-remove-outline'} />{hour ? <><span title={String(hour.nama)} className="min-w-0 flex-1 truncate font-semibold">{String(hour.nama)}</span><span className="shrink-0 font-mono">{range(hour)}</span></> : <span>Belum ada jam kerja</span>}</div>
              </div>
            );
          })}</div>
        </FormSection>
      </FormLayout>
    </div>
  );
}
