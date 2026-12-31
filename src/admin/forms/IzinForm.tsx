import { useEffect, useState } from 'react';
import { adminApi, lookupRows, readRow } from '../lib/api';
import Icon from '../components/Icon';
import { Autocomplete, DateInput, TextInput, type Choice } from '../components/inputs';
import { FormHeader } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { today } from '../lib/format';
import type { IconName } from '../data/icons';
import { useScope } from '../lib/session';
import type { FormProps, Row } from '../types';
import { datePart, FormLayout, FormSection, LampiranField, LampiranSummary, NO_UPLOAD, Note, NoteField, PeopleSection, PeopleSummary, Problem, readPerson, readUpload, savePerPerson, scrollToSection, shortDate, SummaryItem, useRecord } from './FormKit';

const ENDPOINT = '/absensi/ijin-cuti-pegawai';
const STATUS: { label: string; icon: IconName; className: string }[] = [
  { label: 'Pending', icon: 'clock-outline', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  { label: 'Disetujui', icon: 'check-circle-outline', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  { label: 'Ditolak', icon: 'close-circle-outline', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  { label: 'Batal', icon: 'cancel', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
];
const STEPS: { label: string; icon: IconName }[] = [{ label: 'Pegawai', icon: 'account-outline' }, { label: 'Pengajuan', icon: 'file-document-edit-outline' }, { label: 'Review', icon: 'check-decagram-outline' }];
const statusOf = (value: unknown) => STATUS.find((item, index) => String(value) === String(index) || String(value).toUpperCase() === item.label.toUpperCase()) || STATUS[0];

export default function IzinForm({ id, onBack }: FormProps) {
  const scope = useScope();
  const [original, setOriginal] = useState<Row>({ status: 0 });
  const [people, setPeople] = useState<Row[]>([]);
  const [kinds, setKinds] = useState<Choice[]>([]);
  const [values, setValues] = useState({ idJenisIjinCuti: '', noSurat: '', tanggalSurat: today(), tanggalMulai: today(), tanggalSelesai: today(), keterangan: '' });
  const [upload, setUpload] = useState(NO_UPLOAD);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<typeof values>) => setValues(current => ({ ...current, ...patch }));

  useEffect(() => { lookupRows('/jenis-ijin-cuti').then(rows => setKinds(rows.map(row => ({ value: String(row.id), label: String(row.nama ?? row.id) }))), toastError); }, []);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${ENDPOINT}/${encodeURIComponent(recordId)}`);
    setOriginal(row);
    setValues({ idJenisIjinCuti: String(row.idJenisIjinCuti || ''), noSurat: String(row.noSurat || ''), tanggalSurat: datePart(row.tanggalSurat, today()), tanggalMulai: datePart(row.tanggalMulai, today()), tanggalSelesai: datePart(row.tanggalSelesai, today()), keterangan: String(row.keterangan || '') });
    setUpload(readUpload(row));
    setPeople(await readPerson(row.idPegawai));
  });

  const { idJenisIjinCuti, tanggalMulai, tanggalSelesai } = values;
  const reversed = !!tanggalMulai && !!tanggalSelesai && tanggalSelesai < tanggalMulai;
  const dayCount = tanggalMulai && tanggalSelesai && !reversed ? Math.round((Date.parse(tanggalSelesai) - Date.parse(tanggalMulai)) / 86_400_000) + 1 : 0;
  const filled = !!idJenisIjinCuti && !!tanggalMulai && !!tanggalSelesai && !reversed;
  const step = !people.length ? 1 : filled ? 3 : 2;

  const submit = async () => {
    setTried(true);
    const problem: [string, string] | null = !people.length ? ['Pegawai wajib dipilih', 'bagian-pegawai']
      : !idJenisIjinCuti ? ['Jenis izin / cuti wajib dipilih', 'bagian-pengajuan']
      : !tanggalMulai || !tanggalSelesai ? ['Periode izin / cuti wajib diisi', 'bagian-periode']
      : reversed ? ['Tanggal selesai tidak boleh sebelum tanggal mulai', 'bagian-periode']
      : !upload.lampiran ? ['Lampiran wajib diunggah', 'bagian-lampiran'] : null;
    if (problem) { toast(problem[0], 'warning'); return scrollToSection(problem[1]); }
    const payload: Row = { ...original, ...values, lampiran: upload.lampiran, lampiranType: upload.lampiranType, jmlHari: dayCount };
    setSaving(true);
    try {
      if (id) {
        await adminApi({ path: `${ENDPOINT}/${encodeURIComponent(id)}`, method: 'PUT', payload: { ...payload, idPegawai: people[0].id } });
        toast('Data Berhasil Diperbarui');
        onBack();
      // Pengajuan yang dibuat admin langsung disetujui; pengajuan pegawai sendiri menunggu persetujuan.
      } else if (await savePerPerson(people, 'pengajuan', idPegawai => adminApi({ path: ENDPOINT, method: 'POST', payload: { ...payload, idPegawai, status: scope.isPegawai ? 0 : 1 } }))) onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const status = statusOf(original.status);
  return (
    <div>
      <FormHeader title={id ? 'Ubah Pengajuan' : 'Pengajuan Baru'} description="Lengkapi data izin, penugasan, atau cuti pegawai di bawah ini." onBack={onBack}
        badge={id && <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${status.className}`}><Icon name={status.icon} /> {status.label}</span>} />
      <ol aria-label="Tahapan pengajuan" className="mb-6 grid grid-cols-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        {STEPS.map((item, index) => {
          const state = step === index + 1 ? 'aktif' : step > index + 1 ? 'selesai' : 'menunggu';
          return (
            <li key={item.label} aria-current={state === 'aktif' ? 'step' : undefined} className={`relative flex min-w-0 items-center justify-center gap-2 rounded-xl px-2 py-2.5 transition-colors sm:justify-start sm:px-4 ${state === 'aktif' ? 'bg-primary-50 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300' : state === 'selesai' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${state === 'aktif' ? 'bg-primary-600 text-white' : state === 'selesai' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-400 dark:bg-slate-700'}`}><Icon name={state === 'selesai' ? 'check' : item.icon} /></span>
              <span className="hidden min-w-0 sm:block"><span className="block text-[10px] font-semibold uppercase tracking-wider opacity-70">Langkah {index + 1}</span><span className="block truncate text-sm font-semibold">{item.label}</span></span>
            </li>
          );
        })}
      </ol>
      <FormLayout loading={loading} failure={failure} ready={people.length > 0 && filled && !!upload.lampiran} readyTexts={['Data utama sudah lengkap', 'Pengajuan siap disimpan.']} saving={saving} busy={uploading} saveLabel={id ? 'Simpan Perubahan' : 'Simpan Pengajuan'} summaryTitle="Ringkasan Pengajuan" onSubmit={() => void submit()} onBack={onBack}
        summary={<dl className="space-y-4 text-sm">
          <PeopleSummary people={people} />
          <SummaryItem label="Jenis">{kinds.find(item => item.value === idJenisIjinCuti)?.label || '-'}</SummaryItem>
          <div className="border-t border-slate-100 pt-4 dark:border-slate-700"><dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Periode</dt><dd className="mt-1 flex items-start justify-between gap-3"><span className="font-medium text-slate-700 dark:text-slate-200">{shortDate(tanggalMulai)}<br /><span className="text-xs font-normal text-slate-400">s.d.</span> {shortDate(tanggalSelesai)}</span><span className="shrink-0 rounded-lg bg-primary-50 px-2.5 py-1 text-center text-primary-700 dark:bg-primary-950/40 dark:text-primary-300"><strong className="block text-base leading-none">{dayCount}</strong><span className="text-[10px]">hari</span></span></dd></div>
          <LampiranSummary available={!!upload.lampiran} />
        </dl>}>
        <PeopleSection people={people} onChange={setPeople} multiple={!id} tried={tried} description={id ? 'Tentukan pegawai yang mengajukan transaksi ini.' : 'Centang satu atau beberapa pegawai; tiap pegawai disimpan sebagai pengajuan tersendiri.'} note="Pengajuan disimpan terpisah untuk tiap pegawai dengan isian yang sama." />
        <FormSection id="bagian-pengajuan" icon="file-document-edit-outline" tone="violet" title="Detail Pengajuan" description="Pilih jenis transaksi dan isi referensi surat jika tersedia.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2"><Autocomplete label="Jenis Izin / Penugasan / Cuti" required value={idJenisIjinCuti} options={kinds} placeholder="Cari jenis pengajuan..." onChange={value => change({ idJenisIjinCuti: value })} />{tried && !idJenisIjinCuti && <Problem>Jenis izin / cuti wajib dipilih</Problem>}</div>
            <TextInput label="Nomor Surat" value={values.noSurat} placeholder="Contoh: 800/123/2026" prefix={<Icon name="pound" />} onChange={noSurat => change({ noSurat })} />
            <DateInput label="Tanggal Surat" value={values.tanggalSurat} onChange={tanggalSurat => change({ tanggalSurat })} />
          </div>
          <Note>Nomor dan tanggal surat dapat dikosongkan bila belum tersedia.</Note>
        </FormSection>
        <FormSection id="bagian-periode" icon="calendar-range" tone="emerald" title="Periode & Keterangan" description="Tentukan rentang tanggal dan lengkapi informasi pendukung.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div><DateInput label="Tanggal Mulai" required value={tanggalMulai} onChange={value => change({ tanggalMulai: value })} />{tried && !tanggalMulai && <p className="mt-2 text-sm text-rose-600">Tanggal mulai wajib diisi</p>}</div>
            <div><DateInput label="Tanggal Selesai" required min={tanggalMulai} value={tanggalSelesai} onChange={value => change({ tanggalSelesai: value })} />{tried && !tanggalSelesai && <p className="mt-2 text-sm text-rose-600">Tanggal selesai wajib diisi</p>}</div>
          </div>
          <div className={`mt-4 flex items-center gap-3 rounded-xl border px-4 py-3 ${reversed ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300' : 'border-emerald-100 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300'}`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/80 dark:bg-slate-800"><Icon name={reversed ? 'alert-outline' : 'calendar-check-outline'} size="lg" /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{reversed ? 'Periode belum valid' : `${dayCount} hari kalender`}</p><p className="truncate text-xs opacity-80">{reversed ? 'Tanggal selesai tidak boleh sebelum tanggal mulai' : `${shortDate(tanggalMulai)} — ${shortDate(tanggalSelesai)}`}</p></div>
          </div>
          <NoteField id="keterangan-izin" placeholder="Tuliskan alasan, tujuan penugasan, atau keterangan lain..." value={values.keterangan} onChange={keterangan => change({ keterangan })} />
          <LampiranField endpoint={ENDPOINT} value={upload} onChange={setUpload} tried={tried} busy={uploading} onBusy={setUploading} />
        </FormSection>
      </FormLayout>
    </div>
  );
}
