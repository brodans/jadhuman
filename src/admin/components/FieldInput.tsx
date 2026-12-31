import { useId, useState } from 'react';
import { isEmpty } from '../lib/format';
import { optionChoices, rowChoices, scopedParams } from '../lib/lookups';
import { useScope } from '../lib/session';
import type { Field, Filter, Row } from '../types';
import Icon from './Icon';
import { Autocomplete, DateInput, Label, Select, Switch, TextInput, TimeInput } from './inputs';
import LookupModal from './LookupModal';

type Props = {
  field: Field | (Filter & { required?: undefined; placeholder?: string });
  values: Row;
  rows?: Row[];
  loading?: boolean;
  disabled?: boolean;
  /** Perubahan satu atau beberapa kunci sekaligus. */
  onChange: (patch: Row) => void;
};

/** Satu isian formulir sesuai tipenya. */
export default function FieldInput({ field, values, rows, loading, disabled, onChange }: Props) {
  const id = useId();
  const { key, label, required, lookup, options } = field;
  const value = isEmpty(values[key]) ? '' : String(values[key]);
  const set = (next: unknown) => onChange({ [key]: next });
  const hint = 'hint' in field ? field.hint : undefined;
  const placeholder = field.placeholder;
  const common = { label, required, disabled };

  if (lookup?.modal) return <ModalLookup field={field} values={values} disabled={disabled} onChange={onChange} />;
  if (lookup) {
    return <Autocomplete {...common} value={value} loading={loading} options={rowChoices(lookup, rows)} placeholder={placeholder || `Pilih ${label}`}
      onChange={next => set(next ? rows?.find(row => String(row[lookup.value]) === next)?.[lookup.value] ?? next : '')} />;
  }
  const pickOption = (next: string) => set(options?.find(option => String(option.value) === next)?.value ?? '');
  switch (field.type) {
    case 'select':
      return <Select {...common} value={value} options={optionChoices(options)} placeholder={placeholder || `Pilih ${label}`} onChange={pickOption} />;
    case 'textarea':
      return <div><Label htmlFor={id} required={required}>{label}</Label><textarea id={id} rows={field.rows} disabled={disabled} value={value} placeholder={placeholder || `Masukkan ${label}`} onChange={event => set(event.target.value)} className="input-base min-h-24" /></div>;
    case 'radio':
      return (
        <fieldset disabled={disabled}>
          <legend className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label} {required && <span className="text-red-500">*</span>}</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{options?.map(option => <label key={String(option.value)} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300"><input type="radio" name={id} checked={String(option.value) === value} onChange={() => set(option.value)} className="h-4 w-4 accent-primary-600" />{option.label}</label>)}</div>
          {hint && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </fieldset>
      );
    case 'checkbox':
      return <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-600" checked={values[key] === true} disabled={disabled} onChange={event => set(event.target.checked)} /><span className="min-w-0"><span className="block text-sm">{label}</span>{hint && <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}</span></label>;
    case 'toggle':
      return <Switch label={label} hint={hint} disabled={disabled} checked={values[key] === true} valueText={options?.find(option => option.value === (values[key] === true))?.label || (values[key] ? 'Aktif' : 'Nonaktif')} onChange={set} />;
    case 'date':
      return <DateInput {...common} value={value} onChange={set} />;
    case 'time':
      return <TimeInput {...common} value={value} onChange={set} />;
    default:
      return <div><TextInput {...common} type={field.type} autoComplete={field.type === 'password' ? 'new-password' : 'off'} value={value} placeholder={placeholder || `Masukkan ${label}`} onChange={set} />{hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}</div>;
  }
}

function ModalLookup({ field, values, disabled, onChange }: Pick<Props, 'field' | 'values' | 'disabled' | 'onChange'>) {
  const id = useId();
  const scope = useScope();
  const [open, setOpen] = useState(false);
  const { key, label, required } = field;
  const lookup = field.lookup!;
  const modal = lookup.modal!;
  const text = isEmpty(values[key]) ? '' : String(values[modal.labelKey] || values[key]);
  const select = (row: Row) => onChange({
    [key]: row[lookup.value],
    [modal.labelKey]: row[lookup.label],
    ...Object.fromEntries(Object.entries(modal.fills || {}).map(([target, source]) => [target, row[source] ?? ''])),
  });
  return (
    <div>
      <Label htmlFor={id} required={required}>{label}</Label>
      <div className="relative">
        <button id={id} type="button" disabled={disabled} onClick={() => setOpen(true)} className="input-base flex items-center justify-between gap-2 text-left">
          <span className={`truncate ${text ? 'pr-6' : 'text-slate-400'}`}>{text || `Pilih ${label}`}</span><Icon name="magnify" size="lg" className="text-slate-400" />
        </button>
        {text && !disabled && <button type="button" aria-label={`Hapus ${label}`} onClick={() => onChange({ [key]: '', [modal.labelKey]: '' })} className="absolute right-10 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><Icon name="close" size="lg" /></button>}
      </div>
      <LookupModal open={open} title={modal.title} endpoint={lookup.endpoint} columns={modal.columns} params={scopedParams(lookup.endpoint, lookup.params || {}, scope)} searchPlaceholder={modal.searchPlaceholder} selectedIds={text ? [String(values[key])] : []} onSelect={select} onClose={() => setOpen(false)} />
    </div>
  );
}
