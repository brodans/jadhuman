import { useRef, useState, type ReactNode } from 'react';
import { adminApi, fileToDataUrl, readRow } from '../lib/api';
import Icon from '../components/Icon';
import { DateInput, Switch, TextInput } from '../components/inputs';
import Tabs from '../components/Tabs';
import { FormHeader } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { formatDate } from '../lib/format';
import type { IconName } from '../data/icons';
import type { FormProps } from '../types';
import { FormLayout, FormSection, shortDate, SummaryItem, TONES, useRecord } from './FormKit';

const ENDPOINT = '/system/setting-aplikasi';
const NUMBERS = [
  ['intervalMonitoringMenit', 'Interval Monitoring (menit)'], ['intervalTrackingMenit', 'Interval Tracking (menit)'], ['intervalDashboardMenit', 'Interval Dashboard (menit)'], ['intervalCekIjinMenit', 'Interval Cek Izin (menit)'],
  ['kedaluwarsaIjinJam', 'Kedaluwarsa Izin (jam)'], ['radiusAbsensiMeter', 'Radius Presensi (meter)'], ['maxAbsenManual', 'Maks. Absen Manual'], ['maxAktifitasManual', 'Maks. Aktivitas Manual'],
] as const;
const TEXTS = ['fcmApiUrl', 'fcmSenderId', 'fcmServerKey', 'fcmLegacyServerKey', 'emailAplikasi', 'passwordEmailAplikasi', 'mailSmtpHost', 'mailSmtpPort', 'mailSmtpAuth', 'namaAplikasi', 'logoAplikasi', 'faviconAplikasi', 'versiAppMobile'] as const;
type NumberKey = typeof NUMBERS[number][0];
type TextKey = typeof TEXTS[number];
type Group = 'jadwal' | 'fcm' | 'email' | 'logo' | 'versi';
const TABS: { value: Group; label: string; icon: IconName }[] = [{ value: 'jadwal', label: 'Jadwal & Batas', icon: 'timer-cog-outline' }, { value: 'fcm', label: 'FCM', icon: 'bell-badge-outline' }, { value: 'email', label: 'E-mail', icon: 'email-outline' }, { value: 'logo', label: 'Logo & Identitas', icon: 'image-outline' }, { value: 'versi', label: 'Versi', icon: 'cellphone-arrow-down' }];
const IMAGES = [{ key: 'logoAplikasi', title: 'Logo Aplikasi', maxKB: 500, height: 'max-h-28' }, { key: 'faviconAplikasi', title: 'Favicon', maxKB: 4, height: 'max-h-12' }] as const;
const trimmed = (value: string) => value.trim() || null;
/** Kosong disimpan sebagai tanpa nilai, bukan nol. */
const numberOrNull = (value: string) => { const text = value.trim(); const result = Number(text); return text && Number.isFinite(result) ? result : null; };

function Heading({ icon, tone, title, text }: { icon: IconName; tone: keyof typeof TONES; title: string; text: string }) {
  return <div className="mb-5 flex items-start gap-3"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}><Icon name={icon} size="xl" /></span><div><h2 className="font-bold text-slate-900 dark:text-white">{title}</h2><p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{text}</p></div></div>;
}
const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{children}</div>;

export default function SettingAplikasiForm({ id, onBack }: FormProps) {
  const [tab, setTab] = useState<Group>('jadwal');
  const [tmt, setTmt] = useState('');
  const [flags, setFlags] = useState({ autoBatalIjinAktif: false, tampilkanLogoNama: false });
  const [numbers, setNumbers] = useState(() => Object.fromEntries(NUMBERS.map(([key]) => [key, ''])) as Record<NumberKey, string>);
  const [texts, setTexts] = useState(() => Object.fromEntries(TEXTS.map(key => [key, ''])) as Record<TextKey, string>);
  const [changedAt, setChangedAt] = useState('');
  const [reveal, setReveal] = useState(false);
  const [saving, setSaving] = useState(false);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${ENDPOINT}/${encodeURIComponent(recordId)}`);
    const text = (key: string) => String(row[key] ?? '');
    setTmt(text('tmtBerlaku').slice(0, 10));
    setFlags({ autoBatalIjinAktif: !!row.autoBatalIjinAktif, tampilkanLogoNama: !!row.tampilkanLogoNama });
    setNumbers(Object.fromEntries(NUMBERS.map(([key]) => [key, text(key)])) as Record<NumberKey, string>);
    setTexts(Object.fromEntries(TEXTS.map(key => [key, text(key)])) as Record<TextKey, string>);
    setChangedAt(text('timeUpd'));
  });
  const setText = (key: TextKey) => (value: string) => setTexts(current => ({ ...current, [key]: value }));
  const field = (key: TextKey, label: string, placeholder: string) => <TextInput label={label} value={texts[key]} placeholder={placeholder} autoComplete="off" onChange={setText(key)} />;
  const area = (key: 'fcmServerKey' | 'fcmLegacyServerKey', label: string) => <div className="sm:col-span-2"><label htmlFor={key} className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label><textarea id={key} spellCheck={false} autoComplete="off" value={texts[key]} onChange={event => setText(key)(event.target.value)} className="input-base min-h-24 resize-y font-mono text-xs" /></div>;
  const submit = async () => {
    if (!id) return;
    setSaving(true);
    try {
      await adminApi({ path: `${ENDPOINT}/${encodeURIComponent(id)}`, method: 'PUT', payload: { tmtBerlaku: tmt, ...flags, ...Object.fromEntries(NUMBERS.map(([key]) => [key, numberOrNull(numbers[key])])), ...Object.fromEntries(TEXTS.map(key => [key, trimmed(texts[key])])) } });
      toast('Data Berhasil Diperbarui');
      onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  const auto = flags.autoBatalIjinAktif;
  const side = (label: string, value: string) => <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-700"><dt className="text-slate-500">{label}</dt><dd className="font-medium text-slate-800 dark:text-slate-100">{value}</dd></div>;

  return (
    <div>
      <FormHeader title="Ubah Setting Aplikasi" description="Pengaturan berlaku untuk seluruh instansi sejak tanggal mulai berlakunya." onBack={onBack} />
      <FormLayout loading={loading} failure={failure} ready readyTexts={['', '']} saving={saving} saveLabel="Simpan Perubahan" summaryTitle="Ringkasan Setting" summaryIcon="cog-outline" summaryNote={`Terakhir diubah ${changedAt ? formatDate(changedAt, true) : '-'}`} onSubmit={() => void submit()} onBack={onBack}
        status={<div className={`mb-5 flex items-center gap-3 rounded-xl p-3 ${auto ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700/50 dark:text-slate-300'}`}><Icon name={auto ? 'timer-check-outline' : 'timer-off-outline'} size="xl" /><div><p className="text-sm font-semibold">Auto Batal Izin</p><p className="text-xs opacity-80">{auto ? 'Aktif' : 'Nonaktif'}</p></div></div>}
        summary={<dl className="space-y-4 text-sm"><SummaryItem first label="Nama Aplikasi">{texts.namaAplikasi || '-'}</SummaryItem><SummaryItem label="Mulai Berlaku">{shortDate(tmt)}</SummaryItem>{side('Radius Presensi', `${numbers.radiusAbsensiMeter || '-'} meter`)}{side('Kedaluwarsa Izin', `${numbers.kedaluwarsaIjinJam || '-'} jam`)}{side('Versi App Mobile', texts.versiAppMobile || '-')}</dl>}>
        <FormSection id="setting-tmt" icon="calendar-start-outline" title="Masa Berlaku" description="Berlaku untuk seluruh kelompok pengaturan di bawah."><div className="sm:max-w-xs"><DateInput label="Mulai Berlaku" value={tmt} onChange={setTmt} /></div></FormSection>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <Tabs tabs={TABS} value={tab} onChange={setTab} />
          {tab === 'jadwal' && <>
            <Heading icon="timer-cog-outline" tone="emerald" title="Jadwal & Batas" text="Selang tugas terjadwal, radius presensi, dan batas pencatatan manual." />
            <Grid>{NUMBERS.map(([key, label]) => <TextInput key={key} type="number" label={label} placeholder="0" value={numbers[key]} onChange={value => setNumbers(current => ({ ...current, [key]: value }))} />)}<Switch className="sm:col-span-2" label="Auto Batal Izin" hint="Izin yang melewati batas kedaluwarsa dibatalkan otomatis oleh penjadwal." valueText={auto ? 'Aktif' : 'Nonaktif'} checked={auto} onChange={autoBatalIjinAktif => setFlags({ ...flags, autoBatalIjinAktif })} /></Grid>
            <p className="mt-4 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400"><Icon name="information-outline" className="mt-0.5" /> Isian kosong disimpan sebagai tanpa nilai, bukan nol.</p>
          </>}
          {tab === 'fcm' && <><Heading icon="bell-badge-outline" tone="amber" title="Firebase Cloud Messaging" text="Kredensial pengiriman notifikasi ke aplikasi mobile." /><Grid>{field('fcmApiUrl', 'FCM API URL', 'https://fcm.googleapis.com/...')}{field('fcmSenderId', 'FCM Sender ID', '000000000000')}{area('fcmServerKey', 'FCM Server Key')}{area('fcmLegacyServerKey', 'FCM Legacy Server Key')}</Grid></>}
          {tab === 'email' && <><Heading icon="email-outline" tone="sky" title="Pengiriman E-mail" text="Akun dan server SMTP yang dipakai aplikasi untuk berkirim surel." /><Grid>
            <TextInput label="E-mail Aplikasi" type="email" value={texts.emailAplikasi} placeholder="aplikasi@instansi.go.id" prefix={<Icon name="at" />} onChange={setText('emailAplikasi')} />
            <TextInput label="Password E-mail" type={reveal ? 'text' : 'password'} autoComplete="new-password" value={texts.passwordEmailAplikasi} placeholder="••••••••" onChange={setText('passwordEmailAplikasi')} suffix={<button type="button" aria-label={reveal ? 'Sembunyikan' : 'Tampilkan'} onClick={() => setReveal(!reveal)} className="transition-colors hover:text-slate-600 dark:hover:text-slate-300"><Icon name={reveal ? 'eye-off-outline' : 'eye-outline'} size="lg" /></button>} />
            {field('mailSmtpHost', 'SMTP Host', 'smtp.gmail.com')}{field('mailSmtpPort', 'SMTP Port', '587')}{field('mailSmtpAuth', 'SMTP Auth', 'true')}
          </Grid></>}
          {tab === 'logo' && <><Heading icon="image-outline" tone="violet" title="Logo & Identitas" text="Nama dan lambang yang tampil di aplikasi mobile." /><Grid>{field('namaAplikasi', 'Nama Aplikasi', 'Contoh: Presensi Ponorogo')}<Switch label="Tampilkan Logo & Nama" valueText={flags.tampilkanLogoNama ? 'Ya' : 'Tidak'} checked={flags.tampilkanLogoNama} onChange={tampilkanLogoNama => setFlags({ ...flags, tampilkanLogoNama })} />{IMAGES.map(({ key, ...image }) => <ImageField key={key} {...image} value={texts[key]} onChange={setText(key)} />)}</Grid></>}
          {tab === 'versi' && <><Heading icon="cellphone-arrow-down" tone="indigo" title="Versi Aplikasi" text="Versi minimum aplikasi mobile yang dianggap masih berlaku." /><Grid>{field('versiAppMobile', 'Versi App Mobile', '1.0.0')}</Grid></>}
        </section>
      </FormLayout>
    </div>
  );
}

function ImageField({ title, maxKB, height, value, onChange }: { title: string; maxKB: number; height: string; value: string; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const take = async (file?: File) => {
    if (!file) return;
    if (file.size > maxKB * 1024) return toast(`Ukuran berkas melebihi ${maxKB} KB`, 'error');
    try { onChange(await fileToDataUrl(file)); } catch (error) { toastError(error); }
  };
  const pick = () => inputRef.current?.click();
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-1"><span className="text-sm font-medium text-slate-700 dark:text-slate-300">{title}</span><span className="text-xs text-slate-500">Maks. {maxKB} KB</span></div>
      <input ref={inputRef} type="file" accept="image/*" aria-label={title} className="hidden" onChange={event => { void take(event.target.files?.[0]); event.target.value = ''; }} />
      {value ? <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><img src={value} alt={title} className={`${height} w-auto max-w-24 shrink-0 rounded-lg object-contain`} /><div className="flex min-w-0 flex-1 flex-wrap gap-2"><button type="button" onClick={pick} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-primary-300 hover:text-primary-600 dark:border-slate-600 dark:text-slate-300"><Icon name="swap-horizontal" /> Ganti</button><button type="button" onClick={() => onChange('')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/30"><Icon name="delete-outline" /> Hapus</button></div></div>
        : <button type="button" onClick={pick} className="flex min-h-24 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 text-center transition hover:border-primary-400 hover:bg-primary-50/40 dark:border-slate-600 dark:bg-slate-900/20 dark:hover:border-primary-600"><span className="text-sm font-semibold text-slate-700 dark:text-slate-200"><Icon name="image-plus-outline" size="lg" className="mr-1.5 text-primary-600" /> Pilih gambar</span><span className="mt-1 text-xs text-slate-500">Disimpan langsung di dalam setting, bukan sebagai berkas terpisah.</span></button>}
    </div>
  );
}
