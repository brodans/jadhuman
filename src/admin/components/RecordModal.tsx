import { useEffect, useMemo, useState } from 'react';
import { adminApi, readRow } from '../lib/api';
import { toast, toastError } from '../lib/feedback';
import { isEmpty } from '../lib/format';
import { defaultValues, isVisible, missingFields, patternProblem, toInput, toPayload } from '../data/forms';
import { clearDependents, isInstansiKey, useLookupRows } from '../lib/lookups';
import { useScope } from '../lib/session';
import type { PageDef, Row } from '../types';
import FieldInput from './FieldInput';
import { Alert, Button, LoadingText, Modal } from './ui';

type Props = { def: PageDef; row: Row | null; prefill?: Row; onClose: () => void; onSaved: () => void };

/** Formulir tambah/ubah dalam jendela, untuk halaman tanpa form satu layar. */
export default function RecordModal({ def, row, prefill = {}, onClose, onSaved }: Props) {
  const scope = useScope();
  const fields = useMemo(() => def.fields || [], [def]);
  const editing = !!row;
  const id = row ? String(row[def.idKey || 'id']) : '';
  const [values, setValues] = useState<Row>(() => ({ ...defaultValues(fields, scope), ...(editing ? {} : prefill) }));
  const [ready, setReady] = useState(!editing);
  const [saving, setSaving] = useState(false);
  const path = `${def.endpoint}/${encodeURIComponent(id)}`;

  useEffect(() => {
    if (!row) return;
    let active = true;
    readRow(path).then(data => ({ ...row, ...data }), () => row).then(data => {
      if (!active) return;
      setValues(toInput(data, fields));
      setReady(true);
    });
    return () => { active = false; };
  }, [row, path, fields]);

  const { rows, loading } = useLookupRows(fields, values, scope);
  const visible = fields.filter(field => isVisible(field, fields, values, rows, scope)).map(field => field.requiredOnCreate && !editing ? { ...field, required: true } : field);
  const locked = (key: string) => {
    const field = fields.find(item => item.key === key);
    const source = field?.lockedWhenFilled;
    return (!editing && !isEmpty(prefill[key])) || (scope.locked && isInstansiKey(key, field?.lookup))
      || (!!source && !isEmpty(values[source]) && visible.some(item => item.key === source));
  };
  const change = (patch: Row) => setValues(current => {
    let next = { ...current, ...patch };
    // Isian yang diisi bersamaan (mis. unit kerja dari pegawai terpilih) tidak ikut dikosongkan.
    if (Object.keys(patch).length === 1) for (const key of Object.keys(patch)) if (String(current[key]) !== String(patch[key])) next = clearDependents(fields, next, key);
    return next;
  });

  const submit = async () => {
    const missing = missingFields(visible, values);
    if (missing.length) return toast(`${missing[0].label} wajib diisi`, 'warning');
    const problem = patternProblem(visible, values);
    if (problem) return toast(problem, 'warning');
    const shown = new Set(visible.map(field => field.key));
    const payload = toPayload(values, fields);
    for (const field of fields) if (!shown.has(field.key)) payload[field.key] = null;
    setSaving(true);
    try {
      await adminApi({ path: editing ? path : def.endpoint, method: editing ? 'PUT' : 'POST', payload });
      toast(editing ? 'Data Berhasil Diperbarui' : 'Data Berhasil Disimpan');
      onSaved();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };

  const single = def.formColumns ? def.formColumns === 1 : fields.length <= 4;
  return (
    <Modal open persistent title={`${editing ? 'Ubah' : 'Tambah'} ${def.title}`} size={def.formSize || 'md'} onClose={onClose}
      footer={<><Button color="secondary" onClick={onClose}>Batal</Button><Button type="submit" form="resource-form" loading={saving} disabled={!ready}>Simpan</Button></>}>
      {!ready ? <LoadingText /> : (
        <form id="resource-form" noValidate onSubmit={event => { event.preventDefault(); void submit(); }} className={`grid gap-4 ${single ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
          {visible.map((field, index) => (
            <div key={field.key} className="contents">
              {field.group && field.group !== visible[index - 1]?.group && (
                <div className={single ? '' : 'sm:col-span-2'}>
                  {index > 0 && <hr className="mb-3 border-slate-200 dark:border-slate-700" />}
                  <h3 className="text-sm font-semibold text-primary-600 dark:text-primary-400">{field.group}</h3>
                  {field.groupHint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{field.groupHint}</p>}
                </div>
              )}
              <div className={!single && field.span === 2 ? 'sm:col-span-2' : ''}><FieldInput field={field} values={values} rows={rows[field.key]} loading={loading[field.key]} disabled={locked(field.key)} onChange={change} /></div>
            </div>
          ))}
          {def.formNote && <div className={single ? '' : 'sm:col-span-2'}><Alert>{def.formNote}</Alert></div>}
        </form>
      )}
    </Modal>
  );
}
