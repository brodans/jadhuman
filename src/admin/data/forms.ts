import { isEmpty, matches } from '../lib/format';
import { isInstansiKey } from '../lib/lookups';
import type { Scope } from '../lib/session';
import type { Field, Row } from '../types';

export type LookupRows = Record<string, Row[]>;

const optionLabel = (fields: Field[], key: string, values: Row, rows: LookupRows) => {
  const lookup = fields.find(field => field.key === key)?.lookup;
  const row = lookup && (rows[key] || []).find(item => String(item[lookup.value]) === String(values[key]));
  return row && lookup ? String(row[lookup.label] ?? '') : '';
};

export function isVisible(field: Field, fields: Field[], values: Row, rows: LookupRows, scope: Scope): boolean {
  if (field.requiresAllInstansi && !scope.allInstansi) return false;
  if (field.hiddenWhen && matches(field.hiddenWhen, values)) return false;
  if (!matches(field.visibleWhen, values)) return false;
  const rule = field.visibleWhenOptionLabel;
  return !rule || rule.in.some(label => label.toUpperCase() === optionLabel(fields, rule.key, values, rows).toUpperCase());
}

export function defaultValues(fields: Field[], scope: Scope): Row {
  return Object.fromEntries(fields.map(field => [field.key,
    scope.locked && isInstansiKey(field.key, field.lookup) ? scope.kodeInstansi
      : field.default ?? (field.type === 'checkbox' || field.type === 'toggle' ? false : '')]));
}

/** Data server ke isian formulir: tanggal cukup bagian harinya. */
export function toInput(row: Row, fields: Field[]): Row {
  const values = { ...row };
  for (const { key, type } of fields) if (type === 'date' && values[key]) values[key] = String(values[key]).slice(0, 10);
  return values;
}

export const apiDate = (value: unknown) => {
  const text = String(value ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : null;
};

/** Isian formulir ke payload server. Kunci lain dari data yang dibaca ikut dikirim apa adanya. */
export function toPayload(values: Row, fields: Field[]): Row {
  const payload = { ...values };
  for (const field of fields) {
    const { key, type } = field;
    if (!(key in payload)) continue;
    if (field.transient) delete payload[key];
    else if (type === 'date') payload[key] = apiDate(payload[key]);
    else if ((field.lookup || type === 'select' || type === 'radio') && payload[key] === '') payload[key] = null;
    else if (type === 'number') payload[key] = isEmpty(payload[key]) ? null : Number(payload[key]);
  }
  return payload;
}

export const missingFields = (fields: Field[], values: Row) => fields.filter(field => field.required && isEmpty(values[field.key]));

export function patternProblem(fields: Field[], values: Row): string {
  const field = fields.find(item => item.pattern && values[item.key] && !new RegExp(item.pattern).test(String(values[item.key])));
  return field ? field.patternMessage || `Format ${field.label} tidak sesuai` : '';
}
