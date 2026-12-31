import { useEffect, useRef, useState } from 'react';
import { lookupRows } from './api';
import { isEmpty } from './format';
import type { Choice } from '../components/inputs';
import type { Scope } from './session';
import type { Lookup, Option, Row } from '../types';

type Source = { key: string; lookup?: Lookup };

const SCOPED = new Set(['/instansi', '/pegawai', '/unit-organisasi-kerja', '/jenis-roster']);
const HAS_STATUS = new Set(['/instansi', '/unit-organisasi-kerja']);

/** Role "instansi sendiri" hanya melihat referensi instansinya. */
export const scopedParams = (endpoint: string, params: Row, scope: Scope): Row =>
  scope.locked && SCOPED.has(endpoint) ? { ...params, kodeInstansi: scope.kodeInstansi } : params;

export const isInstansiKey = (key: string, lookup?: Lookup) => key === 'kodeInstansi' && lookup?.endpoint === '/instansi';

/**
 * Baris referensi setiap pilihan pada formulir atau penyaring.
 * Pilihan yang bergantung pada pilihan lain dimuat ulang saat induknya berubah.
 */
export function useLookupRows(sources: Source[], values: Row, scope: Scope, activeOnly = false) {
  const [rows, setRows] = useState<Record<string, Row[]>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const requested = useRef<Record<string, string>>({});

  useEffect(() => {
    for (const { key, lookup } of sources) {
      if (!lookup || lookup.modal) continue;
      const parent = lookup.dependsOn;
      const blocked = !!parent && isEmpty(values[parent]);
      const params = scopedParams(lookup.endpoint, {
        ...(activeOnly && HAS_STATUS.has(lookup.endpoint) ? { aktif: true } : {}),
        ...lookup.params,
        ...(parent ? { [lookup.paramKey || parent]: values[parent] } : {}),
      }, scope);
      const signature = blocked ? 'kosong' : JSON.stringify([lookup.endpoint, params]);
      if (requested.current[key] === signature) continue;
      requested.current[key] = signature;
      setRows(current => ({ ...current, [key]: [] }));
      setLoading(current => ({ ...current, [key]: !blocked }));
      if (blocked) continue;
      const settle = (result: Row[]) => {
        if (requested.current[key] !== signature) return false;
        setRows(current => ({ ...current, [key]: result }));
        setLoading(current => ({ ...current, [key]: false }));
        return true;
      };
      // Gagal bukan berarti kosong: lepas penandanya supaya dicoba lagi pada perubahan berikutnya.
      lookupRows(lookup.endpoint, params).then(settle, () => { if (settle([])) delete requested.current[key]; });
    }
  }, [sources, values, scope, activeOnly]);

  return { rows, loading };
}

export const rowChoices = (lookup: Pick<Lookup, 'value' | 'label'>, rows: Row[] = []): Choice[] =>
  rows.map(row => ({ value: String(row[lookup.value] ?? ''), label: String(row[lookup.label] ?? row[lookup.value] ?? '') }));

export const optionChoices = (options: Option[] = []): Choice[] => options.map(option => ({ value: String(option.value), label: option.label }));

/** Kosongkan pilihan yang bergantung (langsung maupun berantai) pada kunci yang berubah. */
export function clearDependents(sources: Source[], values: Row, changed: string): Row {
  let next = values;
  for (const { key, lookup } of sources) {
    if (lookup?.dependsOn !== changed || isEmpty(next[key])) continue;
    next = clearDependents(sources, { ...next, [key]: '' }, key);
  }
  return next;
}
