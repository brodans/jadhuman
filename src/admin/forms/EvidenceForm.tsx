import { useEffect, useState } from 'react';
import { adminApi, lookupRows, readRow } from '../lib/api';
import { Autocomplete, DateInput, Select, TimeInput, type Choice } from '../components/inputs';
import { FormHeader } from '../components/ui';
import { KENDALA } from '../data/definitions';
import { toast, toastError } from '../lib/feedback';
import { today } from '../lib/format';
import { optionChoices } from '../lib/lookups';
import type { FormProps, Row } from '../types';
import { datePart, displayMoment, FormLayout, FormSection, LampiranField, LampiranSummary, NO_UPLOAD, NoteField, nowTime, PeopleSection, PeopleSummary, readPerson, readUpload, savePerPerson, scrollToSection, SummaryItem, timePart, useRecord } from './FormKit';

type Config = {
  endpoint: string;
  /** Kunci pilihan pada data: kegiatan yang diikuti atau jenis kendala. */
  choiceKey: 'idKegiatan' | 'dispensasi';
  choiceLabel: string;
  choiceRequired: boolean;
  titles: [create: string, update: string];
  description: string;
  people: [many: string, one: string];
  peopleNote: string;
  section: [title: string, description: string];
  notePlaceholder: string;
  noun: string;
  ready: string;
  saveLabel: string;
};

const KEGIATAN: Config = {
  endpoint: '/absensi/kehadiran-kegiatan', choiceKey: 'idKegiatan', choiceLabel: 'Kegiatan', choiceRequired: false,
  titles: ['Kehadiran Kegiatan Baru', 'Ubah Kehadiran Kegiatan'],
  description: 'Catat kehadiran pegawai pada kegiatan beserta bukti pendukungnya.',
  people: ['Centang satu atau beberapa pegawai yang mengikuti kegiatan ini.', 'Tentukan pegawai yang mengikuti kegiatan ini.'],
  peopleNote: 'Kehadiran dicatat terpisah untuk tiap pegawai dengan kegiatan, tanggal, dan jam yang sama.',
  section: ['Detail Kehadiran', 'Tentukan tanggal dan kegiatan yang diikuti.'],
  notePlaceholder: 'Tuliskan keterangan kehadiran, mis. nama acara atau lokasi...',
  noun: 'kehadiran', ready: 'Kehadiran siap disimpan.', saveLabel: 'Simpan Kehadiran',
};
const DISPENSASI: Config = {
  endpoint: '/absensi/dispensasi', choiceKey: 'dispensasi', choiceLabel: 'Jenis Kendala', choiceRequired: true,
  titles: ['Kendala Teknis Baru', 'Ubah Kendala Teknis'],
  description: 'Catat kendala teknis presensi pegawai beserta bukti pendukungnya.',
  people: ['Centang satu atau beberapa pegawai yang mengalami kendala yang sama.', 'Tentukan pegawai yang mengalami kendala ini.'],
  peopleNote: 'Dispensasi dicatat terpisah untuk tiap pegawai dengan tanggal, jenis kendala, dan keterangan yang sama.',
  section: ['Detail Kendala', 'Tentukan waktu kejadian dan jenis kendalanya.'],
  notePlaceholder: 'Tuliskan kronologi kendala yang dialami...',
  noun: 'dispensasi', ready: 'Kendala siap disimpan.', saveLabel: 'Simpan Kendala',
};
const KENDALA_CHOICES = optionChoices(KENDALA);

export const KegiatanForm = (props: FormProps) => <EvidenceForm config={KEGIATAN} {...props} />;
export const KendalaForm = (props: FormProps) => <EvidenceForm config={DISPENSASI} {...props} />;

/** Formulir kehadiran kegiatan dan kendala teknis; susunannya sama, hanya pilihannya berbeda. */
function EvidenceForm({ config, id, onBack }: FormProps & { config: Config }) {
  const [original, setOriginal] = useState<Row>({});
  const [people, setPeople] = useState<Row[]>([]);
  const [choices, setChoices] = useState<Choice[]>(config === DISPENSASI ? KENDALA_CHOICES : []);
  const [choice, setChoice] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(nowTime);
  const [note, setNote] = useState('');
  const [upload, setUpload] = useState(NO_UPLOAD);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config === KEGIATAN) lookupRows('/kegiatan').then(rows => setChoices(rows.map(row => ({ value: String(row.id), label: String(row.nama ?? row.id) }))), toastError);
  }, [config]);
  const { loading, failure } = useRecord(id, async recordId => {
    const row = await readRow(`${config.endpoint}/${encodeURIComponent(recordId)}`);
    setOriginal(row);
    setChoice(String(row[config.choiceKey] ?? ''));
    setDate(datePart(row.tanggal, today()));
    setTime(timePart(row.tanggal, '00:00'));
    setNote(String(row.keterangan || ''));
    setUpload(readUpload(row));
    setPeople(await readPerson(row.idPegawai));
  });

  const ready = people.length > 0 && !!date && (!config.choiceRequired || !!choice);
  const submit = async () => {
    setTried(true);
    const problem: [string, string] | null = !people.length ? ['Pegawai wajib dipilih', 'bagian-pegawai']
      : !date ? ['Tanggal wajib diisi', 'bagian-detail']
      : config.choiceRequired && !choice ? ['Jenis kendala wajib dipilih', 'bagian-detail']
      : !upload.lampiran ? ['Lampiran wajib diunggah', 'bagian-lampiran'] : null;
    if (problem) { toast(problem[0], 'warning'); return scrollToSection(problem[1]); }
    const payload: Row = {
      ...original, tanggal: `${date} ${time || '00:00'}`, keterangan: note || null,
      [config.choiceKey]: config === DISPENSASI ? Number(choice) : choice || null,
      lampiran: upload.lampiran, lampiranType: upload.lampiranType || null, filename: upload.filename || null, filesize: upload.filesize || null, filetype: upload.filetype || null,
    };
    setSaving(true);
    try {
      if (id) {
        await adminApi({ path: `${config.endpoint}/${encodeURIComponent(id)}`, method: 'PUT', payload: { ...payload, idPegawai: people[0].id } });
        toast('Data Berhasil Diperbarui');
        onBack();
      } else if (await savePerPerson(people, config.noun, idPegawai => adminApi({ path: config.endpoint, method: 'POST', payload: { ...payload, idPegawai } }))) onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const picker = { label: config.choiceLabel, value: choice, options: choices, onChange: setChoice };
  return (
    <div>
      <FormHeader title={config.titles[id ? 1 : 0]} description={config.description} onBack={onBack} />
      <FormLayout loading={loading} failure={failure} ready={ready} readyTexts={['Data utama sudah lengkap', config.ready]} saving={saving} busy={uploading} saveLabel={id ? 'Simpan Perubahan' : config.saveLabel} onSubmit={() => void submit()} onBack={onBack}
        summary={<dl className="space-y-4 text-sm"><PeopleSummary people={people} /><SummaryItem label={config.choiceLabel}>{choices.find(item => item.value === choice)?.label || '-'}</SummaryItem><SummaryItem label="Tanggal">{displayMoment(date, time)}</SummaryItem><LampiranSummary available={!!upload.lampiran} /></dl>}>
        <PeopleSection people={people} onChange={setPeople} multiple={!id} tried={tried} description={config.people[id ? 1 : 0]} note={config.peopleNote} />
        <FormSection id="bagian-detail" icon={config === KEGIATAN ? 'calendar-check-outline' : 'alert-circle-outline'} tone="violet" title={config.section[0]} description={config.section[1]}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="grid grid-cols-2 gap-4"><DateInput label="Tanggal" required value={date} onChange={setDate} /><TimeInput label="Jam" value={time} onChange={setTime} /></div>
            {config === KEGIATAN ? <Autocomplete {...picker} placeholder="Cari kegiatan..." /> : <Select {...picker} required placeholder="Pilih jenis kendala" />}
          </div>
          <NoteField id="keterangan-bukti" placeholder={config.notePlaceholder} value={note} onChange={setNote} />
          <LampiranField endpoint={config.endpoint} value={upload} onChange={setUpload} tried={tried} busy={uploading} onBusy={setUploading} />
        </FormSection>
      </FormLayout>
    </div>
  );
}
