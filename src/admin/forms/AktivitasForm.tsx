import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminApi, errorMessage, readRow, unwrap } from '../lib/api';
import Icon from '../components/Icon';
import { Autocomplete, DateInput, Label, Select, TextInput, TimeInput } from '../components/inputs';
import { Button, FormHeader } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { today } from '../lib/format';
import type { FormProps, Row } from '../types';
import { datePart, FormLayout, FormSection, LampiranField, LampiranSummary, NO_UPLOAD, NoteField, nowTime, PeopleSection, PeopleSummary, readPerson, readUpload, savePerPerson, scrollToSection, shortDate, SummaryItem, timePart, useRecord } from './FormKit';

const ENDPOINT = '/absensi/manual-tukin';
const JENIS = [{ value: 'TUPOKSI', label: 'Tupoksi' }, { value: 'NON TUPOKSI', label: 'Non Tupoksi' }];

type Period = { id?: string; nama?: string; tahun?: number; batasPengisian?: string };
type Indicator = { id?: string; indikator: string; target?: string; rhk?: string; rhkId?: string; tersimpan?: boolean };
type Plan = { deskripsi: string; indikatorId?: string; rhkId?: string; target?: string; tersimpan?: boolean };
type Kinerja = { indikator?: Indicator[]; rencanaAksi?: Plan[]; periode?: Period; periodeRencanaAksi?: Period; tahun?: number; skp?: { id?: string; jabatan?: string }; rencanaAksiGalat?: string };

const NO_SAVED = { indikatorKerja: '', rencanaAksi: '', periodeId: '', skpId: '' };
const periodName = (period?: Period) => period ? `${period.nama || ''} ${period.tahun || ''}`.trim() : '';
/** Batas pengisian berbentuk "MM-DD"; awalan "+" berarti tahun berikutnya. */
const deadline = (value: string | undefined, year: number) => value ? shortDate(`${year + (value.startsWith('+') ? 1 : 0)}-${value.replace('+', '')}`) : '';
const plansFor = (indicator: Indicator, plans: Plan[]) => plans.some(plan => plan.rhkId) ? plans.filter(plan => plan.rhkId === indicator.rhkId && (!plan.indikatorId || plan.indikatorId === indicator.id)) : plans;
/** Buang isian kembar, dan pertahankan nilai tersimpan yang sudah tidak ada di SKP berjalan. */
function withSaved<T>(items: T[], textOf: (item: T) => string, saved: string, make: (text: string) => T): T[] {
  const unique = items.filter((item, index) => items.findIndex(other => textOf(other) === textOf(item)) === index);
  return !saved || unique.some(item => textOf(item) === saved) ? unique : [make(saved), ...unique];
}
const hint = 'mt-1.5 text-xs text-slate-500 dark:text-slate-400';
const warnBox = 'mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300';

export default function AktivitasForm({ id, onBack }: FormProps) {
  const [people, setPeople] = useState<Row[]>([]);
  const [values, setValues] = useState({ jenis: 'TUPOKSI', idTupoksi: '', indikatorKerja: '', rencanaAksi: '', nonTupoksi: '', deskripsi: '', tanggalMulai: today(), jamMulai: nowTime(), tanggalSelesai: today(), jamSelesai: nowTime(), status: 1 });
  const [saved, setSaved] = useState(NO_SAVED);
  const [oldTupoksi, setOldTupoksi] = useState('');
  const [upload, setUpload] = useState(NO_UPLOAD);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kinerja, setKinerja] = useState<Kinerja | null>(null);
  const [fetching, setFetching] = useState(false);
  const [failed, setFailed] = useState('');
  const cache = useRef(new Map<string, Kinerja>());
  const request = useRef(0);
  const change = (patch: Partial<typeof values>) => setValues(current => ({ ...current, ...patch }));

  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${ENDPOINT}/${encodeURIComponent(recordId)}`);
    const tupoksi = !!(row.idTupoksi || row.indikatorKerja);
    const text = (key: string) => String(row[key] || '');
    setValues({
      jenis: tupoksi ? 'TUPOKSI' : 'NON TUPOKSI', idTupoksi: text('idTupoksi'), indikatorKerja: text('indikatorKerja'), rencanaAksi: text('rencanaAksi'), nonTupoksi: text('nonTupoksi'), deskripsi: text(tupoksi ? 'deskrTupoksi' : 'deskrNonTupoksi'),
      tanggalMulai: datePart(row.tanggalMulai, today()), jamMulai: timePart(row.tanggalMulai, '00:00'), tanggalSelesai: datePart(row.tanggalSelesai), jamSelesai: timePart(row.tanggalSelesai), status: Number(row.status) || 0,
    });
    setSaved({ indikatorKerja: text('indikatorKerja'), rencanaAksi: text('rencanaAksi'), periodeId: text('periodeId'), skpId: text('skpId') });
    setUpload(readUpload(row));
    if (row.idTupoksi) readRow(`/tupoksi/${row.idTupoksi}`).then(item => setOldTupoksi(String(item.nama || '')), () => undefined);
    setPeople(await readPerson(row.idPegawai));
  });

  const tupoksi = values.jenis === 'TUPOKSI';
  const single = people.length === 1;
  const nip = tupoksi && single ? String(people[0].nip || '').trim() : '';
  const loadKinerja = useCallback(async (target: string, force = false) => {
    const token = ++request.current;
    if (force) cache.current.delete(target);
    setFailed('');
    const known = cache.current.get(target);
    setKinerja(known || null);
    setFetching(!!target && !known);
    if (!target || known) return;
    try {
      const result = unwrap(await adminApi({ path: `${ENDPOINT}/ekinerja`, params: { nip: target }, timeoutMs: 120_000 })) as Kinerja;
      cache.current.set(target, result);
      if (token === request.current) setKinerja(result);
    } catch (error) {
      if (token === request.current) setFailed(errorMessage(error, 'SKP e-Kinerja tidak dapat dimuat'));
    } finally { if (token === request.current) setFetching(false); }
  }, []);
  useEffect(() => { void loadKinerja(nip); }, [nip, loadKinerja]);

  const indicators = useMemo(() => withSaved(kinerja?.indikator || [], item => item.indikator, saved.indikatorKerja, indikator => ({ indikator, tersimpan: true })), [kinerja, saved]);
  const indicator = values.indikatorKerja ? indicators.find(item => item.indikator === values.indikatorKerja) : undefined;
  const plans = indicator ? withSaved(plansFor(indicator, kinerja?.rencanaAksi || []), item => item.deskripsi, values.indikatorKerja === saved.indikatorKerja ? saved.rencanaAksi : '', deskripsi => ({ deskripsi, tersimpan: true })) : [];
  const plan = values.rencanaAksi ? plans.find(item => item.deskripsi === values.rencanaAksi) : undefined;
  /** Data lama memakai master tupoksi dan boleh disimpan tanpa indikator SKP. */
  const legacy = tupoksi && !!values.idTupoksi && !values.indikatorKerja;
  const planPeriod = kinerja?.periodeRencanaAksi;
  const older = !!planPeriod && planPeriod.tahun !== kinerja?.tahun;
  const reversed = !!values.tanggalSelesai && values.tanggalSelesai < values.tanggalMulai;
  const ready = people.length > 0 && !!values.tanggalMulai && !reversed && (tupoksi ? single && (legacy || (!!indicator && !!plan)) : !!values.nonTupoksi);

  const changePeople = (next: Row[]) => {
    if (String(next[0]?.id || '') !== String(people[0]?.id || '')) { change({ indikatorKerja: '', rencanaAksi: '' }); setSaved(NO_SAVED); }
    setPeople(next);
  };
  const changeIndicator = (value: string) => {
    const next = indicators.find(item => item.indikator === value);
    const keeps = next && plansFor(next, kinerja?.rencanaAksi || []).some(item => item.deskripsi === values.rencanaAksi);
    change({ indikatorKerja: value, ...(keeps ? {} : { rencanaAksi: '' }) });
  };
  const buildPayload = (): Row => {
    const withIndicator = tupoksi && !!values.indikatorKerja;
    const unchanged = values.indikatorKerja === saved.indikatorKerja && values.rencanaAksi === saved.rencanaAksi;
    const source = unchanged ? saved : { periodeId: (planPeriod || kinerja?.periode)?.id, skpId: kinerja?.skp?.id };
    const moment = (date: string, time: string) => date ? `${date} ${time || '00:00'}` : null;
    return {
      idTupoksi: legacy ? values.idTupoksi : null, indikatorKerja: withIndicator ? values.indikatorKerja : null, rencanaAksi: (withIndicator && values.rencanaAksi) || null,
      periodeId: (withIndicator && source.periodeId) || null, skpId: (withIndicator && source.skpId) || null,
      nonTupoksi: tupoksi ? null : values.nonTupoksi || null, deskrTupoksi: (tupoksi && values.deskripsi) || null, deskrNonTupoksi: tupoksi ? null : values.deskripsi || null,
      tanggalMulai: moment(values.tanggalMulai, values.jamMulai), tanggalSelesai: moment(values.tanggalSelesai, values.jamSelesai),
      lampiran: upload.lampiran || null, lampiranType: upload.lampiranType || null, status: values.status,
    };
  };
  const submit = async () => {
    setTried(true);
    const activity = 'bagian-aktivitas';
    const problem: [string, string] | null = !people.length ? ['Pegawai wajib dipilih', 'bagian-pegawai']
      : tupoksi && !single ? ['Aktivitas tupoksi hanya bisa dicatat untuk satu pegawai', 'bagian-pegawai']
      : fetching && !legacy ? ['SKP e-Kinerja masih dimuat, mohon tunggu sebentar', activity]
      : tupoksi && !indicator && !legacy ? ['Indikator kinerja wajib dipilih', activity]
      : tupoksi && !legacy && !plan ? ['Rencana aksi wajib dipilih', activity]
      : !tupoksi && !values.nonTupoksi ? ['Uraian non tupoksi wajib diisi', activity]
      : !values.tanggalMulai ? ['Tanggal mulai wajib diisi', activity]
      : reversed ? ['Tanggal selesai tidak boleh sebelum tanggal mulai', activity]
      : !upload.lampiran ? ['Lampiran wajib diunggah', 'bagian-lampiran'] : null;
    if (problem) { toast(problem[0], 'warning'); return scrollToSection(problem[1]); }
    setSaving(true);
    try {
      const payload = buildPayload();
      if (id) {
        await adminApi({ path: `${ENDPOINT}/${encodeURIComponent(id)}`, method: 'PUT', payload: { ...payload, idPegawai: people[0].id } });
        toast('Data Berhasil Diperbarui');
        onBack();
      } else if (await savePerPerson(people, 'aktivitas', idPegawai => adminApi({ path: ENDPOINT, method: 'POST', payload: { ...payload, idPegawai } }))) onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const multiple = !id && !tupoksi;
  const reload = <Button size="sm" variant="outline" icon="refresh" onClick={() => void loadKinerja(nip, true)}>Muat Ulang</Button>;
  return (
    <div>
      <FormHeader title={id ? 'Ubah Aktivitas Pegawai' : 'Aktivitas Pegawai Baru'} description="Catat aktivitas tupoksi atau non tupoksi pegawai beserta bukti pendukungnya." onBack={onBack} />
      <FormLayout loading={loading} failure={failure} ready={ready} readyTexts={['Data utama sudah lengkap', 'Aktivitas siap disimpan.']} saving={saving} busy={uploading} saveLabel={id ? 'Simpan Perubahan' : 'Simpan Aktivitas'} onSubmit={() => void submit()} onBack={onBack}
        status={fetching && !legacy && <div className="mb-5 flex items-center gap-3 rounded-xl bg-primary-50 p-3 text-primary-700 dark:bg-primary-950/30 dark:text-primary-300"><Icon name="loading" size="xl" /><div><p className="text-sm font-semibold">Memuat SKP e-Kinerja</p><p className="text-xs opacity-80">Indikator kinerja dan rencana aksi segera tersedia.</p></div></div>}
        summary={<dl className="space-y-4 text-sm">
          <PeopleSummary people={people} />
          <SummaryItem label={!tupoksi ? 'Non Tupoksi' : legacy ? 'Tupoksi' : 'Indikator Kinerja'}>{tupoksi ? values.indikatorKerja || oldTupoksi || '-' : values.nonTupoksi || '-'}</SummaryItem>
          {tupoksi && <SummaryItem label="Rencana Aksi">{values.rencanaAksi || '-'}</SummaryItem>}
          <SummaryItem label="Periode">{shortDate(values.tanggalMulai)} {values.jamMulai}<br /><span className="text-xs font-normal text-slate-400">s.d.</span> {values.tanggalSelesai ? `${shortDate(values.tanggalSelesai)} ${values.jamSelesai}` : 'Belum diakhiri'}</SummaryItem>
          <LampiranSummary available={!!upload.lampiran} />
        </dl>}>
        <PeopleSection people={people} onChange={changePeople} multiple={multiple} removable={!id} tried={tried} description={multiple ? 'Centang satu atau beberapa pegawai yang menjalankan aktivitas yang sama.' : 'Tentukan pegawai yang menjalankan aktivitas ini.'}
          note={tupoksi ? 'Indikator kinerja dan rencana aksi diambil dari SKP e-Kinerja masing-masing pegawai, sehingga aktivitas tupoksi hanya bisa dicatat untuk satu pegawai. Sisakan satu pegawai, atau pilih jenis Non Tupoksi.' : 'Aktivitas dicatat terpisah untuk tiap pegawai.'} />
        <FormSection id="bagian-aktivitas" icon="clipboard-text-clock-outline" tone="violet" title="Detail Aktivitas" description="Tentukan jenis tugas dan periode pelaksanaannya.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Select label="Jenis Aktivitas" required clearable={false} value={values.jenis} options={JENIS} onChange={jenis => change({ jenis })} />
            <div className="sm:col-span-2">
              {!tupoksi ? <TextInput label="Uraian Tugas" required value={values.nonTupoksi} placeholder="Contoh: Rapat koordinasi lintas OPD" onChange={nonTupoksi => change({ nonTupoksi })} />
                : fetching ? <Waiting label="Indikator Kinerja" text="Memuat indikator kinerja..." required={!legacy} />
                : <>
                  <Autocomplete label="Indikator Kinerja" required={!legacy} disabled={!single || !indicators.length} value={values.indikatorKerja} options={indicators.map(item => ({ value: item.indikator, label: item.indikator }))} onChange={changeIndicator}
                    placeholder={!people.length ? 'Pilih pegawai terlebih dahulu' : !single ? 'Hanya bisa untuk satu pegawai' : indicators.length ? 'Cari indikator kinerja...' : 'Indikator kinerja tidak tersedia'} />
                  {indicator?.tersimpan ? <p className={hint}>Tersimpan dari SKP sebelumnya; tidak ada lagi di SKP periode berjalan.</p>
                    : indicator && <p className={hint}>{indicator.target && <span className="font-medium text-slate-600 dark:text-slate-300">Target: {indicator.target}</span>}{indicator.rhk && <span className="block">RHK: {indicator.rhk}</span>}</p>}
                </>}
            </div>
          </div>
          {tupoksi && <>
            {people.length > 1 ? <p className={`flex items-start gap-2 ${warnBox}`}><Icon name="alert-outline" className="mt-0.5" /> Aktivitas tupoksi hanya bisa dicatat untuk satu pegawai karena indikator kinerjanya diambil dari SKP e-Kinerja masing-masing. Sisakan satu pegawai, atau pilih jenis Non Tupoksi.</p>
              : fetching ? <KinerjaProgress nama={String(people[0]?.nama || '')} />
              : failed ? <div className={`flex flex-col gap-2 sm:flex-row sm:items-center ${warnBox}`}><p className="flex flex-1 items-start gap-2"><Icon name="alert-outline" className="mt-0.5" /> {failed}. Coba muat ulang, atau pilih jenis Non Tupoksi.</p>{reload}</div>
              : kinerja && <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400"><span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 font-semibold text-primary-700 dark:bg-primary-950/50 dark:text-primary-300"><Icon name="briefcase-check-outline" size="sm" /> SKP e-Kinerja</span><span>{[`${kinerja.periode?.nama || ''} ${kinerja.tahun || ''}`.trim(), kinerja.skp?.jabatan, planPeriod && `${older ? 'SKP & rencana' : 'Rencana'} aksi ${periodName(planPeriod)}`].filter(Boolean).join(' · ')}</span></p>}
            {legacy && <p className="mt-3 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400"><Icon name="information-outline" className="mt-0.5" /> <span>Tupoksi lama: <span className="font-medium text-slate-700 dark:text-slate-200">{oldTupoksi || '-'}</span>. Tetap tersimpan sampai indikator kinerja dipilih.</span></p>}
            <div className="mt-5">
              {fetching ? <Waiting label="Rencana Aksi" text="Menunggu indikator kinerja..." required={!legacy} /> : <>
                <Autocomplete label="Rencana Aksi" required={!legacy} disabled={!plans.length} value={values.rencanaAksi} options={plans.map(item => ({ value: item.deskripsi, label: item.deskripsi }))} onChange={rencanaAksi => change({ rencanaAksi })}
                  placeholder={!indicator ? 'Pilih indikator kinerja terlebih dahulu' : plans.length ? 'Cari rencana aksi...' : kinerja?.rencanaAksiGalat ? 'Rencana aksi tidak tersedia' : 'Belum ada rencana aksi'} />
                {kinerja?.rencanaAksiGalat && !plans.length ? <div className="mt-1.5 flex flex-col gap-2 text-xs text-amber-600 dark:text-amber-400 sm:flex-row sm:items-start"><p className="flex flex-1 items-start gap-1.5"><Icon name="alert-outline" /> <span>{kinerja.rencanaAksiGalat}.{!legacy && ' Rencana aksi wajib diisi, jadi aktivitas tupoksi belum bisa disimpan. Muat ulang setelah rencana aksi dibuat di e-Kinerja, atau pilih jenis Non Tupoksi.'}</span></p>{reload}</div>
                  : indicator && !plans.length && kinerja ? <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400"><Icon name="alert-outline" /> Belum ada rencana aksi untuk indikator ini pada {periodName(planPeriod || kinerja.periode)}. Rencana aksi wajib diisi, jadi aktivitas tupoksi belum bisa disimpan; pilih indikator lain atau jenis Non Tupoksi.</p>
                  : planPeriod && plans.length ? <p className={`flex items-start gap-1.5 ${hint}`}><Icon name="information-outline" /> <span>Penilaian {periodName(kinerja?.periode)} belum dibuat di e-Kinerja, jadi {older ? `indikator kinerja dan rencana aksi diambil dari SKP ${planPeriod.tahun} periode ${periodName(planPeriod)}` : `rencana aksi diambil dari ${periodName(planPeriod)}`} (batas pengisian {deadline(planPeriod.batasPengisian, planPeriod.tahun || kinerja?.tahun || 0)}).{plan?.target && <span className="block font-medium text-slate-600 dark:text-slate-300">Target: {plan.target}</span>}</span></p>
                  : plan?.target && <p className={hint}><span className="font-medium text-slate-600 dark:text-slate-300">Target: {plan.target}</span></p>}
              </>}
            </div>
          </>}
          <NoteField id="deskripsi-aktivitas" label="Deskripsi" placeholder="Uraikan pelaksanaan tugas, hasil, atau catatan lain..." value={values.deskripsi} onChange={deskripsi => change({ deskripsi })} />
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="grid grid-cols-2 gap-4"><DateInput label="Tanggal Mulai" required value={values.tanggalMulai} onChange={tanggalMulai => change({ tanggalMulai })} /><TimeInput label="Jam Mulai" value={values.jamMulai} onChange={jamMulai => change({ jamMulai })} /></div>
            <div><div className="grid grid-cols-2 gap-4"><DateInput label="Tanggal Selesai" value={values.tanggalSelesai} onChange={tanggalSelesai => change({ tanggalSelesai })} /><TimeInput label="Jam Selesai" value={values.jamSelesai} onChange={jamSelesai => change({ jamSelesai })} /></div>
              <p className={hint}>{reversed ? <span className="text-rose-600"><Icon name="alert-circle-outline" size="sm" /> Tanggal selesai tidak boleh sebelum tanggal mulai</span> : 'Kosongkan bila aktivitas belum diakhiri.'}</p></div>
          </div>
          <LampiranField endpoint={ENDPOINT} value={upload} onChange={setUpload} tried={tried} busy={uploading} onBusy={setUploading} />
        </FormSection>
      </FormLayout>
    </div>
  );
}

const Waiting = ({ label, text, required }: { label: string; text: string; required: boolean }) => <div><Label required={required}>{label}</Label><div className="input-base flex items-center gap-2 text-slate-400"><Icon name="loading" size="lg" className="text-primary-500" /> {text}</div></div>;

function KinerjaProgress({ nama }: { nama: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setSeconds(current => current + 1), 1000); return () => window.clearInterval(timer); }, []);
  return (
    <div role="status" className="mt-4 flex items-start gap-3 rounded-xl border border-primary-100 bg-primary-50/60 p-4 dark:border-primary-900/60 dark:bg-primary-950/20">
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center"><span className="absolute inset-0 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600 motion-reduce:animate-none dark:border-primary-900 dark:border-t-primary-400" /><Icon name="cloud-sync-outline" size="lg" className="text-primary-600 dark:text-primary-300" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Mengambil SKP dari e-Kinerja BKN</p><span aria-hidden="true" className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium tabular-nums text-primary-700 shadow-sm dark:bg-slate-800 dark:text-primary-300">{seconds} dtk</span></div>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Indikator kinerja dan rencana aksi {nama && `milik ${nama} `}sedang dimuat. {seconds >= 10 ? 'Server BKN sedang lambat merespons, mohon tunggu — paling lama sekitar satu menit.' : 'Biasanya hanya beberapa detik.'}</p>
        <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400"><Icon name="lightbulb-on-outline" className="mt-px" /> Sambil menunggu, Anda bisa mengisi deskripsi, tanggal, dan lampiran di bawah.</p>
      </div>
    </div>
  );
}
