import { useEffect, useState, type ReactNode } from 'react';
import { adminApi, fileToDataUrl, lookupRows, unwrap, uploadLampiran } from '../lib/api';
import { base64ToBlob, downloadBlob } from '../lib/excel';
import { toast, toastError } from '../lib/feedback';
import { formatDate, isEmpty } from '../lib/format';
import type { IconName } from '../data/icons';
import type { ImportConfig, Row, SheetError, SheetImport, SheetPreview, SheetResult } from '../types';
import Icon from './Icon';
import { Autocomplete, Label, TextInput, type Choice } from './inputs';
import { Alert, Button, FileDrop, Modal, Stepper } from './ui';

const STEPS: { title: string; icon: IconName }[] = [{ title: 'Upload File', icon: 'upload' }, { title: 'Preview Data', icon: 'eye' }, { title: 'Selesai', icon: 'check' }];
const TONES = {
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300',
};
const MAX_PREVIEW = 500;

function Counters({ items }: { items: [label: string, value: number, tone: keyof typeof TONES][] }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{items.map(([label, value, tone]) => <div key={label} className={`rounded-xl p-3 text-center ${TONES[tone]}`}><p className="text-lg font-bold">{value.toLocaleString('id-ID')}</p><p className="text-xs">{label}</p></div>)}</div>;
}

function Working() {
  return <div className="py-8 text-center"><div className="mx-auto flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-primary-100 text-primary-600 dark:bg-primary-900/30"><Icon name="database-import-outline" size={40} /></div><p className="mt-4 font-medium text-slate-600 dark:text-slate-400">Memproses data...</p><p className="mt-1 text-sm text-slate-400">Jangan tutup halaman ini sampai selesai.</p></div>;
}

function Finished({ success, errors, note }: { success: number; errors: SheetError[]; note?: string }) {
  const clean = !errors.length;
  return (
    <div className="space-y-6 py-8">
      <div className="text-center">
        <div className="relative mx-auto inline-block">
          <div className={`flex h-20 w-20 items-center justify-center rounded-full text-white ${clean ? 'bg-emerald-500' : 'bg-amber-500'}`}><Icon name={clean ? 'check' : 'alert'} size={42} /></div>
          {!clean && <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-yellow-500 px-1 text-xs font-bold text-white shadow-lg">{errors.length}</span>}
        </div>
        <p className="mt-4 text-xl font-semibold text-slate-800 dark:text-white">{clean ? 'Import Berhasil!' : 'Import Selesai dengan Catatan'}</p>
        <p className="mt-1 text-slate-500">{success} data berhasil diimport</p>
        {note && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      </div>
      {!clean && (
        <div className="max-h-[260px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm"><thead className="sticky top-0 bg-slate-50 dark:bg-slate-800"><tr><th className="px-4 py-2.5 text-left">Baris</th><th className="px-4 py-2.5 text-left">Keterangan</th></tr></thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">{errors.map((error, index) => <tr key={index}><td className="px-4 py-2.5 font-mono text-slate-500">{error.row || '-'}</td><td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{error.message}</td></tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}

type PreviewColumn = ImportConfig['previewColumns'][number];

function PreviewTable({ columns, rows }: { columns: PreviewColumn[]; rows: { row: Row; note: ReactNode; bad: boolean }[] }) {
  const cell = 'border-b border-r border-slate-200 px-3 py-2.5 dark:border-slate-700';
  return (
    <>
      <div className="max-h-[340px] overflow-auto border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-max text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800"><tr><th className={`${cell} text-center font-semibold text-slate-700 dark:text-slate-200`}>Baris</th>{columns.map(column => <th key={column.key} className={`${cell} font-semibold text-slate-700 dark:text-slate-200 ${column.align === 'center' ? 'text-center' : 'text-left'}`}>{column.label}</th>)}<th className={`${cell} text-left font-semibold text-slate-700 dark:text-slate-200`}>Keterangan</th></tr></thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">{rows.slice(0, MAX_PREVIEW).map(({ row, note, bad }, index) => (
            <tr key={index} className={bad ? 'bg-red-50/60 dark:bg-red-950/20' : ''}>
              <td className="border-r border-slate-200 px-3 py-2.5 text-center text-slate-500 dark:border-slate-700">{String(row.row ?? index + 1)}</td>
              {columns.map(column => <td key={column.key} className={`border-r border-slate-200 px-3 py-2.5 dark:border-slate-700 ${column.align === 'center' ? 'text-center' : ''} ${column.mono ? 'font-mono text-xs' : ''} ${column.strong ? 'font-medium' : ''}`}>{isEmpty(row[column.key]) ? '-' : column.format === 'date' ? formatDate(row[column.key]) : String(row[column.key])}</td>)}
              <td className="px-3 py-2.5">{note}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {rows.length > MAX_PREVIEW && <p className="text-xs text-slate-500 dark:text-slate-400">Menampilkan {MAX_PREVIEW} dari {rows.length} baris; seluruh baris valid tetap diproses.</p>}
    </>
  );
}

const Problem = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-300"><Icon name="alert-circle-outline" size="sm" />{children}</span>;

type ShellProps = { title: string; step: number; busy: boolean; canNext: boolean; canSave: boolean; saveLabel: string; onNext: () => void; onSave: () => void; onBack: () => void; onClose: () => void; children: ReactNode };

function Shell({ title, step, busy, canNext, canSave, saveLabel, onNext, onSave, onBack, onClose, children }: ShellProps) {
  return (
    <Modal open title={title} size="2xl" persistent onClose={() => { if (!(step === 3 && busy)) onClose(); }}
      footer={<div className="flex w-full justify-between">
        <div>{step === 2 && <Button variant="outline" color="secondary" icon="arrow-left" onClick={onBack}>Kembali ke Upload</Button>}</div>
        <div className="flex gap-2">
          {step < 3 && <Button color="secondary" onClick={onClose}>Batal</Button>}
          {step === 1 && <Button icon="eye" loading={busy} disabled={!canNext} onClick={onNext}>Preview</Button>}
          {step === 2 && <Button icon="database-import-outline" disabled={!canSave} onClick={onSave}>{saveLabel}</Button>}
          {step === 3 && <Button disabled={busy} onClick={onClose}>Tutup</Button>}
        </div>
      </div>}>
      <Stepper steps={STEPS} current={step} />
      <div className="mt-6">{children}</div>
    </Modal>
  );
}

/* ── Impor lewat endpoint server ────────────────────────────────────── */

type ServerProps = { title: string; endpoint: string; config: ImportConfig; onClose: () => void; onDone: () => void };

export function ServerImportModal({ title, endpoint, config, onClose, onDone }: ServerProps) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Row>({});
  const [result, setResult] = useState<Row>({});
  const [choices, setChoices] = useState<Choice[]>((config.lookup.options || []).map(option => ({ value: String(option.value), label: option.label })));
  const [noSurat, setNoSurat] = useState('');
  const [choice, setChoice] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [lampiran, setLampiran] = useState<File | null>(null);

  useEffect(() => {
    if (!config.lookup.endpoint) return;
    let active = true;
    lookupRows(config.lookup.endpoint).then(rows => { if (active) setChoices(rows.map(row => ({ value: String(row.id), label: String(row.nama ?? row.id) }))); }, toastError);
    return () => { active = false; };
  }, [config]);

  const rows = Array.isArray(preview.data) ? preview.data as Row[] : [];
  const valid = rows.filter(row => !row.error);
  const template = async () => {
    setBusy(true);
    try {
      const response = await adminApi({ path: `${endpoint}/import/template` }) as { base64?: string; contentType?: string };
      if (!response.base64) throw new Error('Template tidak tersedia.');
      downloadBlob(base64ToBlob(response.base64, response.contentType), config.templateFilename);
    } catch (error) { toastError(error); } finally { setBusy(false); }
  };
  const next = async () => {
    if (!file) return;
    setBusy(true);
    try {
      setPreview(unwrap(await adminApi({ path: `${endpoint}/import/preview`, method: 'POST', timeoutMs: 120_000, file: { dataUrl: await fileToDataUrl(file), name: file.name, type: file.type, field: 'file' } })));
      setStep(2);
    } catch (error) { toastError(error); } finally { setBusy(false); }
  };
  const save = async () => {
    if (!choice) return toast(`${config.lookup.label} wajib dipilih`, 'warning');
    if (!valid.length) return toast('Tidak ada baris yang bisa diimpor', 'warning');
    if (!lampiran) return toast('Lampiran wajib diunggah', 'warning');
    setBusy(true);
    setStep(3);
    try {
      const uploaded = await uploadLampiran(endpoint, lampiran);
      const option = config.lookup.options?.find(item => String(item.value) === choice);
      const saved = unwrap(await adminApi({ path: `${endpoint}/import`, method: 'POST', timeoutMs: 180_000, payload: { ...(config.noSurat ? { noSurat } : {}), [config.lookup.key]: option ? option.value : choice, keterangan, ...uploaded, data: valid } }));
      setResult(saved);
      if (Number(saved.successCount || 0) > 0) { toast('Data berhasil diimpor'); onDone(); }
    } catch (error) { toastError(error); setStep(2); } finally { setBusy(false); }
  };

  const errors = (Array.isArray(result.errors) ? result.errors as (Row | string)[] : []).map(item => typeof item === 'string' ? { row: 0, message: item } : { ...item, row: Number(item.row || 0), message: [item.nip, item.message ?? item.error].filter(Boolean).join(' · ') });
  return (
    <Shell title={title} step={step} busy={busy} canNext={!!file} canSave={valid.length > 0 && !!choice && !!lampiran} saveLabel={`Proses Import (${valid.length})`} onNext={() => void next()} onSave={() => void save()} onBack={() => setStep(1)} onClose={onClose}>
      {step === 1 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-primary-200 bg-primary-50/60 p-4 dark:border-primary-900 dark:bg-primary-950/30">
            <div className="flex items-start gap-3"><Icon name="information-outline" size="xl" className="mt-0.5 text-primary-600 dark:text-primary-400" />
              <div className="min-w-0 space-y-2 text-sm">
                <p className="font-semibold text-slate-800 dark:text-slate-100">Siapkan berkas Excel sesuai template</p>
                <p className="text-slate-600 dark:text-slate-400">Berkas harus memuat kolom berikut dengan urutan yang sama:</p>
                <div className="flex flex-wrap gap-1.5">{config.excelColumns.map((column, index) => <span key={column} className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs font-medium text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200"><span className="text-primary-500">{index + 1}</span> {column}</span>)}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{config.note}</p>
              </div>
            </div>
            <div className="mt-3 flex justify-end"><Button size="sm" variant="outline" icon="download" disabled={busy} onClick={() => void template()}>Unduh Template</Button></div>
          </div>
          <FileDrop file={file} onChange={setFile} accept=".xlsx" maxMB={5} hint="Format yang didukung: .xlsx · maksimal 5 MB" />
        </div>
      )}
      {step === 2 && (
        <div className="space-y-5">
          <Counters items={[['Total Baris', Number(preview.totalRows ?? rows.length), 'blue'], ['Valid', Number(preview.validCount ?? valid.length), 'green'], ['Error', Number(preview.errorCount ?? rows.length - valid.length), 'red'], [config.existLabel, Number(preview.existCount ?? 0), 'amber']]} />
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <div className="mb-3 flex flex-wrap items-center gap-2"><Icon name="form-select" size="lg" className="text-primary-600" /><h3 className="text-sm font-bold text-primary-600 dark:text-primary-400">{config.formTitle}</h3><span className="text-xs text-slate-500 dark:text-slate-400">Berlaku untuk seluruh baris yang diimpor</span></div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className={config.noSurat ? '' : 'sm:col-span-2'}><Autocomplete label={config.lookup.label} required value={choice} options={choices} placeholder={config.lookup.placeholder} onChange={setChoice} /></div>
              {config.noSurat && <TextInput label="Nomor Surat" value={noSurat} placeholder="Contoh: 800/123/2026" onChange={setNoSurat} />}
              <div className="sm:col-span-2"><Label htmlFor="import-keterangan">Keterangan</Label><textarea id="import-keterangan" rows={2} value={keterangan} onChange={event => setKeterangan(event.target.value)} className="input-base" /></div>
              <div className="sm:col-span-2"><Label required>Lampiran</Label><FileDrop compact file={lampiran} onChange={setLampiran} accept=".jpg,.jpeg,.png,.pdf" maxMB={1} hint="JPG, PNG, atau PDF · Maksimal 1 MB" /></div>
            </div>
          </div>
          <PreviewTable columns={config.previewColumns} rows={rows.map(row => ({ row, bad: !!row.error, note: row.error ? <Problem>{String(row.error)}</Problem> : row.exist ? <span className="text-xs text-amber-600">{config.existLabel}</span> : <span className="text-xs text-emerald-600">Siap diimpor</span> }))} />
        </div>
      )}
      {step === 3 && (busy ? <Working /> : <Finished success={Number(result.successCount || 0)} errors={errors} note={config.doneNote} />)}
    </Shell>
  );
}

/* ── Impor yang divalidasi di browser ───────────────────────────────── */

export function SheetImportModal({ title, config, hint, onClose, onDone }: { title: string; config: SheetImport; hint?: string; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<SheetPreview>({ data: [], errors: [], totalRows: 0 });
  const [result, setResult] = useState<SheetResult>({ successCount: 0, errors: [] });
  const next = async () => {
    if (!file) return;
    setBusy(true);
    try { setPreview(await config.preview(file)); setStep(2); } catch (error) { toastError(error); } finally { setBusy(false); }
  };
  const save = async () => {
    setBusy(true);
    setStep(3);
    try {
      const saved = await config.save(preview.data);
      setResult(saved);
      if (saved.successCount) { toast('Data berhasil diimpor'); onDone(); }
    } catch (error) { toastError(error, 'Gagal mengimpor file.'); setStep(2); } finally { setBusy(false); }
  };
  const rows = [...preview.data.map(row => ({ row, bad: false, note: <span className="text-xs text-emerald-600">{row.exist ? 'Sudah ada' : 'Data baru'}</span> as ReactNode })), ...preview.errors.map(row => ({ row: row as Row, bad: true, note: <Problem>{row.message}</Problem> as ReactNode }))].sort((a, b) => Number(a.row.row || 0) - Number(b.row.row || 0));
  return (
    <Shell title={title} step={step} busy={busy} canNext={!!file} canSave={preview.data.length > 0} saveLabel={`Proses Import (${preview.data.length})`} onNext={() => void next()} onSave={() => void save()} onBack={() => setStep(1)} onClose={onClose}>
      {step === 1 && (
        <div>
          <FileDrop file={file} onChange={setFile} accept=".xlsx" maxMB={5} hint="Format yang didukung: .xlsx · maksimal 5 MB" />
          <button type="button" onClick={() => { config.template().catch(toastError); }} className="mt-3 inline-flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400"><Icon name="download" />Unduh Template</button>
          {hint && <div className="mt-4"><Alert>{hint}</Alert></div>}
        </div>
      )}
      {step === 2 && <div className="space-y-4"><Counters items={[['Total Baris', preview.totalRows, 'blue'], ['Valid', preview.data.length, 'green'], ['Error', preview.errors.length, 'red'], ['Sudah Ada', preview.data.filter(row => row.exist).length, 'amber']]} /><PreviewTable columns={config.columns.map(column => ({ key: column.key, label: column.title }))} rows={rows} /></div>}
      {step === 3 && (busy ? <Working /> : <Finished success={result.successCount} errors={result.errors} />)}
    </Shell>
  );
}
