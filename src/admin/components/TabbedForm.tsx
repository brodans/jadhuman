import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminApi, fileToDataUrl, listRows, readRow, unwrap } from '../lib/api';
import { confirmDelete, toast, toastError } from '../lib/feedback';
import { cellText, formatDate, isEmpty, matches } from '../lib/format';
import { apiDate, defaultValues, isVisible, missingFields, toInput, toPayload } from '../data/forms';
import { photoSources, useAttachment } from '../lib/lampiran';
import { clearDependents, isInstansiKey, useLookupRows } from '../lib/lookups';
import { useScope, type Scope } from '../lib/session';
import type { ChildDef, Field, FormTab, HistoryWrite, PageDef, PhotoDef, Row } from '../types';
import FieldInput from './FieldInput';
import Icon from './Icon';
import { ActionButton, Button, FormHeader, LoadingText, Modal } from './ui';

const historyDate = (row: Row) => String(row.tglMulai ?? '').slice(0, 10);
const childRows = async (endpoint: string, parentKey: string, id: string) => (await listRows(endpoint, { [parentKey]: id, pageSize: 100 })).items;

/** Nilai yang sedang berlaku diambil dari baris histori dengan TMT terbaru. */
async function historyPrefill(writes: HistoryWrite[], id: string): Promise<Row> {
  const patches = await Promise.all(writes.map(async write => {
    const rows = await childRows(write.endpoint, write.parentKey, id).catch(() => [] as Row[]);
    const latest = rows.reduce<Row | null>((best, row) => !best || historyDate(row) > historyDate(best) ? row : best, null);
    if (!latest) return {};
    const patch: Row = { [write.tmtKey]: historyDate(latest) };
    for (const key of [...write.keys, ...(write.prefillKeys || [])]) if (!isEmpty(latest[key])) patch[key] = latest[key];
    return patch;
  }));
  return Object.assign({}, ...patches) as Row;
}

/** Catat perubahan penempatan ke histori: TMT yang sama diperbarui, TMT baru menambah baris. */
async function writeHistories(writes: HistoryWrite[], id: string, values: Row) {
  for (const write of writes) {
    const start = String(values[write.tmtKey] ?? '').slice(0, 10);
    if (!start || write.required.some(key => isEmpty(values[key]))) continue;
    const payload: Row = { [write.parentKey]: id, tglMulai: apiDate(start), ...Object.fromEntries(write.keys.map(key => [key, isEmpty(values[key]) ? null : values[key]])) };
    try {
      const same = (await childRows(write.endpoint, write.parentKey, id)).find(row => historyDate(row) === start);
      if (!same) await adminApi({ path: write.endpoint, method: 'POST', payload });
      else if (write.keys.some(key => String(same[key] ?? '') !== String(payload[key] ?? ''))) await adminApi({ path: `${write.endpoint}/${same.id}`, method: 'PUT', payload: { ...payload, id: same.id } });
    } catch { toast(`${write.label} gagal dicatat. Periksa dan lengkapi lewat tabnya.`, 'warning'); }
  }
}

const sameAsParent = (field: Field, values: Row, parent: Row) => {
  const rule = field.lockedWhenSame;
  return !!rule && !isEmpty(values[rule.key]) && String(values[rule.key]) === String(parent[rule.parentKey] ?? '');
};

type Props = { def: PageDef; id: string | null; onBack: () => void };

/** Formulir satu layar bertab: data utama, foto, dan riwayat. */
export default function TabbedForm({ def, id, onBack }: Props) {
  const scope = useScope();
  const tabs = def.tabs || [];
  const idKey = def.idKey || 'id';
  const employee = def.path === '/master/pegawai';
  const fields = useMemo(() => (def.tabs || []).flatMap(tab => tab.fields || []), [def]);
  const [savedId, setSavedId] = useState(id || '');
  const [values, setValues] = useState<Row>(() => id ? {} : defaultValues(fields, scope));
  const [loading, setLoading] = useState(!!id);
  const [failure, setFailure] = useState('');
  const [active, setActive] = useState(tabs[0]?.id);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [filled, setFilled] = useState<Record<string, boolean>>({});
  const { rows, loading: lookupLoading } = useLookupRows(fields, values, scope);
  const writes = useMemo(() => def.historyWrites || [], [def]);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    Promise.all([readRow(`${def.endpoint}/${encodeURIComponent(id)}`), historyPrefill(writes, id)]).then(
      ([row, history]) => { if (alive) { setValues({ ...toInput(row, fields), ...history }); setLoading(false); } },
      error => { if (alive) { setFailure(error instanceof Error ? error.message : 'Data gagal dimuat.'); setLoading(false); } },
    );
    return () => { alive = false; };
  }, [def, id, fields, writes]);

  const change = (patch: Row) => setValues(current => {
    let next = { ...current, ...patch };
    for (const key of Object.keys(patch)) if (String(current[key]) !== String(patch[key])) next = clearDependents(fields, next, key);
    for (const field of fields) {
      if (sameAsParent(field, next, next) && !isEmpty(next[field.key])) next = { ...next, [field.key]: '' };
      const source = field.derivedFrom?.find(item => !isEmpty(next[item.key]) && derivedValue(item, next, rows, fields));
      if (source && field.derivedFrom?.some(item => item.key in patch)) next = { ...next, [field.key]: derivedValue(source, next, rows, fields) };
    }
    return next;
  });
  const refreshHistory = async () => { if (savedId && writes.length) { const patch = await historyPrefill(writes, savedId); setValues(current => ({ ...current, ...patch })); } };
  const markFilled = useCallback((key: string, value: boolean) => setFilled(current => current[key] === value ? current : { ...current, [key]: value }), []);

  const tab = tabs.find(item => item.id === active) || tabs[0];
  const visible = (list: Field[] = []) => list.filter(field => isVisible(field, fields, values, rows, scope));
  const isLocked = (field: Field) => (!!field.lockedWithoutAllInstansi && !scope.allInstansi) || (scope.locked && isInstansiKey(field.key, field.lookup));

  const save = async () => {
    setTried(true);
    const missing = missingFields(visible(tab.fields).filter(field => !isLocked(field)), values);
    if (missing.length) {
      toast(`Lengkapi field wajib: ${missing.map(field => field.label).join(', ')}`, 'warning');
      const target = document.getElementById(`field-${missing[0].key}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(values, fields);
      let targetId = savedId;
      if (savedId) {
        await adminApi({ path: `${def.endpoint}/${encodeURIComponent(savedId)}`, method: 'PUT', payload });
        toast('Data Berhasil Diperbarui');
      } else {
        const created = unwrap(await adminApi({ path: def.endpoint, method: 'POST', payload }));
        targetId = String(created[idKey] ?? values[idKey] ?? '');
        setValues(current => toInput({ ...current, ...created }, fields));
        setSavedId(targetId);
        toast('Data Berhasil Disimpan');
      }
      if (targetId) await writeHistories(writes, targetId, values);
      setTried(false);
      if (savedId && def.backAfterUpdate) onBack();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const title = `${savedId ? 'Ubah' : 'Tambah'} ${def.baseTitle || def.title}`;
  const complete = (item: FormTab) => item.fields ? !missingFields(item.fields, values).length : !!filled[item.id];
  return (
    <div>
      <FormHeader title={title} description="Lengkapi data pada setiap bagian. Bagian riwayat terbuka setelah data utama tersimpan." onBack={onBack} />
      <div className="min-w-0 rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        {employee && (
          <div className="flex items-center gap-3 px-4 py-[18px] sm:gap-4 sm:p-6">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-[15px] font-bold text-primary-700 dark:bg-primary-950/40 dark:text-primary-300 sm:size-14 sm:rounded-2xl sm:text-lg">{String(values.nama || '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || 'PG'}</span>
            <div className="min-w-0 flex-1"><p className="text-xs font-medium text-slate-500 dark:text-slate-400">{savedId ? 'Data pegawai' : 'Pegawai baru'}</p><h2 className="mt-1 break-words text-base font-semibold text-slate-900 dark:text-white">{String(values.nama || 'Lengkapi profil pegawai')}</h2><p className="mt-1 break-all text-xs text-slate-500 dark:text-slate-400">{values.nip ? `NIP ${values.nip}` : 'Mulai dari identitas dan data kepegawaian.'}</p></div>
            <span className="hidden rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-600 dark:text-slate-300 sm:block">{savedId ? 'Ubah data' : 'Tambah data'}</span>
          </div>
        )}
        <nav aria-label="Bagian formulir" className="flex gap-1 overflow-x-auto rounded-t-2xl border-b border-slate-200/70 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900 sm:gap-2 sm:p-3">
          {tabs.map(item => {
            const locked = !!item.requiresSaved && !savedId;
            const current = item.id === tab.id;
            return (
              <button key={item.id} type="button" disabled={locked} aria-pressed={current} title={locked ? 'Simpan data terlebih dahulu sebelum mengisi bagian ini' : item.label} onClick={() => setActive(item.id)}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:px-4 sm:py-2.5 sm:text-sm ${current ? 'bg-primary-600 text-white shadow-sm shadow-primary-600/20' : 'text-slate-500 hover:bg-white hover:text-primary-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-primary-300'} ${locked ? 'cursor-not-allowed opacity-40' : ''}`}>
                <Icon name={item.icon} size="lg" /><span className="whitespace-nowrap">{item.label}</span>
                {locked ? <Icon name="lock-outline" size="xs" /> : complete(item) && <span className={`flex h-4 w-4 items-center justify-center rounded-full ${current ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300'}`}><Icon name="check" size="xs" /></span>}
              </button>
            );
          })}
        </nav>
        {loading ? <LoadingText /> : failure ? <div className="p-10 text-center text-sm text-rose-600">{failure}</div>
          : tab.fields ? <FieldsPanel fields={visible(tab.fields)} allFields={fields} sidebar={employee} values={values} rows={rows} loading={lookupLoading} tried={tried} saving={saving} isLocked={isLocked} onChange={change} onSave={() => void save()} onCancel={onBack} />
          : tab.photo ? <PhotoPanel photo={tab.photo} id={savedId} name={String(values.nama || '')} subtitle={String(values.nip || '')} onState={value => markFilled(tab.id, value)} />
          : (
            <div className="min-w-0 rounded-b-2xl bg-slate-50/60 p-3 dark:bg-slate-900/20 sm:p-6"><div className="mx-auto max-w-6xl space-y-8">
              {[{ id: tab.id, label: tab.label, icon: tab.icon, child: tab.child, visibleWhen: undefined }, ...(tab.childSections || [])].map(section => section.child && (!section.visibleWhen || matches(section.visibleWhen, values) || filled[section.id]) && (
                <ChildPanel key={section.id} child={section.child} label={section.label} icon={section.icon} parent={values} parentId={savedId} scope={scope} onCount={count => markFilled(section.id, count > 0)} onChanged={() => void refreshHistory()} />
              ))}
            </div></div>
          )}
      </div>
    </div>
  );
}

function derivedValue(source: { key: string; optionKey: string }, values: Row, rows: Record<string, Row[]>, fields: Field[]): unknown {
  const lookup = fields.find(field => field.key === source.key)?.lookup;
  const row = lookup && (rows[source.key] || []).find(item => String(item[lookup.value]) === String(values[source.key]));
  return row && !isEmpty(row[source.optionKey]) ? row[source.optionKey] : undefined;
}

type FieldsPanelProps = { fields: Field[]; allFields: Field[]; sidebar: boolean; values: Row; rows: Record<string, Row[]>; loading: Record<string, boolean>; tried: boolean; saving: boolean; isLocked: (field: Field) => boolean; onChange: (patch: Row) => void; onSave: () => void; onCancel: () => void };

function FieldsPanel({ fields, allFields, sidebar, values, rows, loading, tried, saving, isLocked, onChange, onSave, onCancel }: FieldsPanelProps) {
  const groups = fields.reduce<{ title: string; icon: Field['groupIcon']; hint?: string; fields: Field[] }[]>((list, field) => {
    const last = list[list.length - 1];
    if (last && last.title === field.group) last.fields.push(field);
    else list.push({ title: field.group || 'Data', icon: field.groupIcon, hint: field.groupHint, fields: [field] });
    return list;
  }, []);
  const labelOf = (key?: string) => allFields.find(field => field.key === key)?.label || '';
  const describe = (field: Field) => {
    const parent = field.lookup?.dependsOn;
    const fixed = isLocked(field);
    if (sameAsParent(field, values, values)) return { field: { ...field, placeholder: field.lockedWhenSame!.placeholder }, disabled: true, hint: field.lockedWhenSame!.hint, fixed };
    if (parent && isEmpty(values[parent])) return { field: { ...field, placeholder: `Pilih ${labelOf(parent)} terlebih dahulu` }, disabled: true, fixed };
    if (field.derivedFrom && field.lookup) {
      const sources = field.derivedFrom.filter(item => fields.some(other => other.key === item.key) && !isEmpty(values[item.key]));
      if (!sources.length) return { field: { ...field, placeholder: `Pilih ${labelOf(field.derivedFrom[field.derivedFrom.length - 1]?.key)} terlebih dahulu` }, disabled: true, fixed };
      const derived = sources.map(item => derivedValue(item, values, rows, allFields)).find(value => !isEmpty(value));
      const key = field.lookup.value;
      const choices = isEmpty(derived) ? rows[field.key] : (rows[field.key] || []).filter(row => String(row[key]) === String(derived) || String(row[key]) === String(values[field.key]));
      return { field, rows: choices, disabled: fixed, fixed };
    }
    return { field, disabled: fixed, fixed };
  };
  return (
    <form noValidate onSubmit={event => { event.preventDefault(); onSave(); }}>
      <div className={sidebar ? 'lg:grid lg:grid-cols-[220px_minmax(0,1fr)]' : ''}>
        {sidebar && (
          <aside className="px-3 pt-4 sm:px-5 lg:sticky lg:top-24 lg:self-start lg:py-6 lg:pr-0">
            <p className="mb-3 hidden text-[11px] font-bold uppercase tracking-[.07em] text-slate-500 lg:block">Navigasi data utama</p>
            <div className="flex gap-1.5 overflow-x-auto pb-1.5 lg:flex-col lg:overflow-visible">{groups.map((group, index) => <button key={group.title} type="button" onClick={() => document.getElementById(`form-section-${index}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-700 dark:text-slate-300 dark:hover:bg-slate-700"><Icon name={group.icon || 'form-select'} /><span>{group.title}</span><Icon name="chevron-right" size="sm" className="ml-auto !hidden lg:!inline" /></button>)}</div>
            <p className="mt-3 hidden text-[11px] leading-[1.7] text-slate-500 lg:block">Field bertanda * wajib diisi.</p>
          </aside>
        )}
        <div className="min-w-0 space-y-4 p-3 sm:space-y-5 sm:p-5">
          {groups.map((group, index) => (
            <section key={group.title} id={`form-section-${index}`} className="scroll-mt-24 rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-700 dark:bg-slate-800 sm:p-5">
              <div className="mb-4 flex min-w-0 items-start gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-700/80"><Icon name={group.icon || 'form-select'} size="xl" className="text-primary-600 dark:text-primary-400" /><div className="min-w-0"><h3 className="text-sm font-bold text-slate-900 dark:text-white">{group.title}</h3>{group.hint && <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{group.hint}</p>}</div></div>
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                {group.fields.map(item => {
                  const state = describe(item);
                  const missing = tried && item.required && !state.fixed && isEmpty(values[item.key]);
                  return (
                    <div key={item.key} id={`field-${item.key}`} className={`min-w-0 ${item.span === 2 ? 'sm:col-span-2' : ''}`}>
                      <FieldInput field={state.field} values={values} rows={state.rows || rows[item.key]} loading={loading[item.key]} disabled={state.disabled} onChange={onChange} />
                      {state.fixed && <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400"><Icon name="lock-outline" size="xs" />Hanya dapat diubah oleh pengelola lintas instansi</p>}
                      {state.hint && <p className="mt-1.5 text-[11px] text-slate-400">{state.hint}</p>}
                      {missing && <p role="alert" className="mt-1.5 flex items-center gap-1 text-xs text-rose-600"><Icon name="alert-circle-outline" size="sm" />{item.label} wajib diisi</p>}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-slate-200/70 bg-white/95 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-16px_rgba(15,23,42,.3)] backdrop-blur dark:border-slate-700 dark:bg-slate-800/95 sm:px-5 sm:py-4">
        <p className="hidden items-center gap-1 text-xs text-slate-500 dark:text-slate-400 sm:flex"><Icon name="information-outline" size="sm" />Field bertanda * wajib diisi.</p>
        <div className="flex flex-1 gap-2 sm:flex-none"><Button variant="outline" color="secondary" onClick={onCancel} className="flex-1 sm:flex-none">Batal</Button><Button type="submit" icon="content-save" loading={saving} className="flex-1 sm:flex-none">Simpan</Button></div>
      </div>
    </form>
  );
}

function PhotoPanel({ photo, id, name, subtitle, onState }: { photo: PhotoDef; id: string; name: string; subtitle: string; onState: (value: boolean) => void }) {
  const [saved, setSaved] = useState<{ id: string; path: string }>({ id: '', path: '' });
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [version, setVersion] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    readRow(`${photo.getEndpoint}/${id}`).then(row => { if (active) { const next = { id: String(row.id || ''), path: String(row.foto || '') }; setSaved(next); onState(!!next.path); } }, () => { if (active) setSaved({ id: '', path: '' }); });
    return () => { active = false; };
    // onState hanya penanda di induk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, id, version]);
  const { file, loading, error } = useAttachment(photoSources(saved.path));
  const upload = async (next?: File) => {
    if (!next || busy) return;
    if (!photo.accept.split(',').includes(next.type)) return toast('Berkas harus berupa gambar', 'warning');
    if (next.size > photo.maxSizeMB * 1024 * 1024) return toast(`Ukuran berkas melebihi ${photo.maxSizeMB} MB`, 'error');
    setBusy(true);
    try {
      await adminApi({ path: photo.uploadEndpoint, method: 'POST', file: { dataUrl: await fileToDataUrl(next), name: next.name, type: next.type, field: photo.fileField, extra: { [photo.parentKey]: id } } });
      toast('Foto berhasil diunggah');
      setVersion(current => current + 1);
    } catch (reason) { toastError(reason); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!await confirmDelete('Foto')) return;
    setBusy(true);
    try {
      await adminApi({ path: `${photo.deleteEndpoint}/${saved.id}`, method: 'DELETE' });
      setSaved({ id: '', path: '' });
      onState(false);
      toast('Data Berhasil Dihapus');
    } catch (reason) { toastError(reason); } finally { setBusy(false); }
  };
  const shown = file?.kind === 'image';
  return (
    <div className="rounded-b-2xl bg-slate-50/60 p-3 dark:bg-slate-900/20 sm:p-6"><div className="mx-auto max-w-5xl">
      <PanelIntro icon="camera-account" title="Foto Profil Pegawai" text="Unggah foto formal yang jelas untuk memudahkan identifikasi pegawai." />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Unggah Foto</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pilih berkas dari perangkat atau tarik ke area di bawah ini.</p>
          <input ref={inputRef} type="file" accept={photo.accept} className="hidden" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); void upload(event.dataTransfer.files[0]); }}
            className={`mt-4 flex min-h-48 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 text-center transition-all disabled:cursor-wait disabled:opacity-60 ${over ? 'border-primary-500 bg-primary-50 ring-4 ring-primary-100 dark:bg-primary-950/30' : 'border-slate-300 bg-slate-50/60 hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-600 dark:bg-slate-900/30'}`}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-primary-600 shadow-sm dark:bg-slate-800"><Icon name={busy ? 'loading' : 'cloud-upload-outline'} size={28} /></span>
            <span className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">{busy ? 'Mengunggah...' : 'Klik atau tarik foto ke sini'}</span>
            <span className="mt-1 text-xs text-slate-500">JPG, PNG, atau GIF · Maksimal {photo.maxSizeMB} MB</span>
          </button>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {([['account-box-outline', 'Foto formal', 'Wajah menghadap depan dan terlihat jelas.'], ['image-filter-center-focus', 'Latar sederhana', 'Gunakan pencahayaan baik dan latar polos.']] as const).map(([icon, head, text]) => <div key={head} className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/30"><Icon name={icon} size="lg" className="text-primary-600" /><div><p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{head}</p><p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{text}</p></div></div>)}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400"><Icon name="information-outline" />Foto langsung tersimpan setelah unggahan berhasil.</p>
        </section>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="bg-gradient-to-br from-primary-500 to-primary-700 px-5 pb-16 pt-5 text-xs font-semibold uppercase tracking-wider text-white/75">Preview Profil</div>
          <div className="flex flex-col items-center px-5 pb-5 text-center">
            <div className="-mt-12 flex h-28 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-slate-100 shadow-lg dark:border-slate-800 dark:bg-slate-700">{shown ? <img src={file.url} alt="" className="h-full w-full object-cover" /> : loading ? <Icon name="loading" size="2xl" /> : <span className="text-2xl font-bold text-slate-400 dark:text-slate-300">{name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || 'PG'}</span>}</div>
            <h3 className="mt-3 line-clamp-2 text-sm font-bold text-slate-900 dark:text-white">{name || 'Nama Pegawai'}</h3>
            <p className="mt-1 text-xs text-slate-500">{subtitle || '-'}</p>
            <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${shown ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'}`}><Icon name={shown ? 'check-circle' : 'alert-circle-outline'} size="sm" />{shown ? 'Foto tersedia' : 'Belum ada foto'}</span>
            {saved.path && error && <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-rose-50 p-2 text-left text-[11px] text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"><Icon name="image-broken-variant" size="sm" />Foto tersimpan tidak dapat ditampilkan. Unggah ulang untuk memperbaikinya.</p>}
            <div className="mt-4 flex w-full gap-2"><Button size="sm" variant="outline" icon="camera-outline" disabled={busy} onClick={() => inputRef.current?.click()} className="flex-1">{saved.path ? 'Ganti' : 'Unggah'}</Button>{saved.id && <Button size="sm" variant="outline" color="danger" icon="delete-outline" disabled={busy} onClick={() => void remove()} className="flex-1">Hapus Foto</Button>}</div>
          </div>
        </section>
      </div>
    </div></div>
  );
}

function PanelIntro({ icon, title, text }: { icon: FormTab['icon']; title: string; text: string }) {
  return <div className="flex min-w-0 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/40 dark:text-primary-300"><Icon name={icon} size="2xl" /></span><div><h2 className="font-bold text-slate-900 dark:text-white">{title}</h2><p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{text}</p></div></div>;
}

const HISTORY_PAGE = 5;

function ChildPanel({ child, label, icon, parent, parentId, scope, onCount, onChanged }: { child: ChildDef; label: string; icon: FormTab['icon']; parent: Row; parentId: string; scope: Scope; onCount: (count: number) => void; onChanged: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failure, setFailure] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<{ row: Row | null } | null>(null);
  useEffect(() => {
    let active = true;
    childRows(child.endpoint, child.parentKey, parentId).then(items => { if (active) { setRows(items); setFailure(''); onCount(items.length); } }, error => { if (active) { setRows([]); setFailure(error instanceof Error ? error.message : 'Riwayat gagal dimuat.'); } });
    return () => { active = false; };
    // onCount hanya penanda di induk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child, parentId, version]);
  const canWrite = !child.writeRequiresAllInstansi || scope.allInstansi;
  const canAdd = canWrite && matches(child.addWhen, parent);
  const history = child.columns[0].key === 'tglMulai';
  const title = child.title || label;
  const changed = () => { setEditing(null); setVersion(current => current + 1); onChanged(); };
  const remove = async (row: Row) => {
    if (!await confirmDelete('Data')) return;
    try { await adminApi({ path: `${child.endpoint}/${row.id}`, method: 'DELETE' }); toast('Data Berhasil Dihapus'); changed(); } catch (error) { toastError(error); }
  };
  const list = rows || [];
  const last = Math.max(1, Math.ceil(list.length / HISTORY_PAGE));
  const current = Math.min(page, last);
  const shown = list.slice((current - 1) * HISTORY_PAGE, current * HISTORY_PAGE);
  const latest = history ? list.reduce<Row | null>((best, row) => !best || historyDate(row) > historyDate(best) ? row : best, null) : null;
  const tools = (row: Row) => canWrite && <div className="flex justify-center gap-1.5"><ActionButton icon="pencil-outline" label="Ubah" onClick={() => setEditing({ row })} /><ActionButton icon="trash-can-outline" label="Hapus" color="red" onClick={() => void remove(row)} /></div>;
  const mark = (row: Row) => row === latest && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">Terbaru</span>;
  const pageButton = 'inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return (
    <div className="min-w-0">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PanelIntro icon={icon} title={title} text={child.hint || (history ? 'Kelola riwayat yang berlaku berdasarkan tanggal mulai (TMT).' : 'Kelola lokasi presensi yang dipakai instansi ini.')} />
        {canAdd && <Button icon="plus" onClick={() => setEditing({ row: null })}>{history ? 'Tambah Riwayat' : 'Tambah'}</Button>}
      </div>
      {list.length > 0 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {([['database-outline', String(list.length), history ? 'Total riwayat tercatat' : 'Total lokasi', 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'], ...(latest ? [['calendar-clock-outline', formatDate(latest.tglMulai), 'TMT terbaru', 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300'] as const] : [])] as const).map(([name, value, text, tone]) => <div key={text} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}><Icon name={name} size="xl" /></span><div><p className="text-lg font-bold leading-none text-slate-900 dark:text-white">{value}</p><p className="mt-1 text-[11px] text-slate-500">{text}</p></div></div>)}
        </div>
      )}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        {!rows ? <LoadingText label="Memuat riwayat..." className="min-h-56" /> : !list.length ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 py-10 text-center"><span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-300"><Icon name={icon} size={32} /></span><h3 className="mt-4 text-sm font-bold text-slate-800 dark:text-slate-100">{failure || (history ? 'Belum ada riwayat' : 'Belum ada data')}</h3><p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">{child.emptyText || 'Data yang ditambahkan akan tampil di sini.'}</p>{canAdd && !failure && <div className="mt-4"><Button size="sm" icon="plus" onClick={() => setEditing({ row: null })}>{history ? 'Tambah Riwayat Pertama' : 'Tambah'}</Button></div>}</div>
        ) : <>
          <div className="hidden overflow-x-auto lg:block"><table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-left text-[10px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400"><tr><th className="w-14 px-5 py-3 font-semibold">#</th>{child.columns.map(column => <th key={column.key} className="px-5 py-3 font-semibold">{column.title}</th>)}{canWrite && <th className="w-28 px-5 py-3 text-center font-semibold">Aksi</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/80">{shown.map((row, index) => <tr key={String(row.id)} className="transition-colors hover:bg-primary-50/40 dark:hover:bg-primary-950/10"><td className="px-5 py-4"><span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-100 px-2 text-xs font-bold text-slate-500 dark:bg-slate-700 dark:text-slate-300">{(current - 1) * HISTORY_PAGE + index + 1}</span></td>{child.columns.map((column, position) => <td key={column.key} className={`px-5 py-4 ${column.date ? 'whitespace-nowrap tabular-nums' : ''}`}>{childText(column, row)}{position === 0 && mark(row)}</td>)}{canWrite && <td className="px-5 py-4">{tools(row)}</td>}</tr>)}</tbody>
          </table></div>
          <div className="divide-y divide-slate-200 dark:divide-slate-700 lg:hidden">{shown.map(row => (
            <article key={String(row.id)} className="p-4">
              <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 break-words text-sm font-bold text-slate-800 dark:text-slate-100">{childText(child.columns[0], row)}{mark(row)}</h3>{tools(row)}</div>
              <dl className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/30">{child.columns.slice(1).map(column => <div key={column.key}><dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{column.title}</dt><dd className="mt-0.5 break-words text-sm font-medium text-slate-700 dark:text-slate-200">{childText(column, row)}</dd></div>)}</dl>
            </article>
          ))}</div>
          {last > 1 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-700 dark:bg-slate-900/30"><button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} className={pageButton}><Icon name="chevron-left" />Sebelumnya</button><span className="font-medium text-slate-500">Halaman <strong className="text-slate-800 dark:text-slate-100">{current}</strong> / {last}</span><button type="button" disabled={current >= last} onClick={() => setPage(current + 1)} className={pageButton}>Berikutnya<Icon name="chevron-right" /></button></div>}
        </>}
      </section>
      {editing && <ChildModal child={child} title={title} row={editing.row} parent={parent} parentId={parentId} scope={scope} onClose={() => setEditing(null)} onSaved={changed} />}
    </div>
  );
}

const childText = (column: ChildDef['columns'][number], row: Row) => typeof row[column.key] === 'boolean' && !column.options ? (row[column.key] ? 'Ya' : 'Tidak') : cellText(column, row);

function ChildModal({ child, title, row, parent, parentId, scope, onClose, onSaved }: { child: ChildDef; title: string; row: Row | null; parent: Row; parentId: string; scope: Scope; onClose: () => void; onSaved: () => void }) {
  const { fields } = child;
  const [values, setValues] = useState<Row>(() => row ? toInput({ ...row, [child.parentKey]: parentId }, fields) : { ...defaultValues(fields, scope), ...Object.fromEntries((child.defaultsFromParent || []).map(key => [key, parent[key]])), [child.parentKey]: parentId });
  const [saving, setSaving] = useState(false);
  const { rows, loading } = useLookupRows(fields, values, scope);
  const change = (patch: Row) => setValues(current => {
    let next = { ...current, ...patch };
    for (const key of Object.keys(patch)) if (String(current[key]) !== String(patch[key])) next = clearDependents(fields, next, key);
    for (const field of fields) if (sameAsParent(field, next, parent) && !isEmpty(next[field.key])) next = { ...next, [field.key]: '' };
    return next;
  });
  const save = async () => {
    const missing = missingFields(fields, values);
    if (missing.length) return toast(`Lengkapi field wajib: ${missing.map(field => field.label).join(', ')}`, 'warning');
    setSaving(true);
    try {
      await adminApi({ path: row ? `${child.endpoint}/${row.id}` : child.endpoint, method: row ? 'PUT' : 'POST', payload: toPayload(values, fields) });
      toast('Data Berhasil Disimpan');
      onSaved();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  return (
    <Modal open persistent title={`${row ? 'Ubah' : 'Tambah'} ${title}`} size="md" onClose={onClose} footer={<><Button color="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="child-form" icon="content-save-outline" loading={saving}>Simpan</Button></>}>
      <form id="child-form" noValidate onSubmit={event => { event.preventDefault(); void save(); }} className="grid grid-cols-1 gap-4">
        {fields.map(field => {
          const same = sameAsParent(field, values, parent);
          const parentKey = field.lookup?.dependsOn;
          const waiting = !!parentKey && isEmpty(values[parentKey]);
          const placeholder = same ? field.lockedWhenSame?.placeholder : waiting ? `Pilih ${fields.find(item => item.key === parentKey)?.label || ''} terlebih dahulu` : field.placeholder;
          return <div key={field.key}><FieldInput field={{ ...field, placeholder }} values={values} rows={rows[field.key]} loading={loading[field.key]} disabled={same || waiting || (scope.locked && isInstansiKey(field.key, field.lookup))} onChange={change} />{same && <p className="mt-1.5 text-[11px] text-slate-400">{field.lockedWhenSame?.hint}</p>}</div>;
        })}
      </form>
    </Modal>
  );
}
