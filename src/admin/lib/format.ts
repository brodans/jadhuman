import type { Column, Condition, Row } from '../types';

const pad = (value: number) => String(value).padStart(2, '0');

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Tanggal server dibaca apa adanya (jam WIB tanpa zona); yang berzona diubah ke WIB. */
export function formatDate(value: unknown, withTime = false): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(text);
  if (match && match[4] && /(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      const wib = new Date(date.getTime() + 7 * 3600_000);
      match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(wib.toISOString());
    }
  }
  if (!match) return text;
  const date = `${match[3]}/${match[2]}/${match[1]}`;
  return withTime && match[4] ? `${date} ${match[4]}:${match[5]}` : date;
}

export function nowText(): string {
  const now = new Date();
  return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

const formatNumber = (value: unknown, maximumFractionDigits = 2) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits }).format(Number(value || 0));

export const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

const matchesOne = (actual: unknown, expected: unknown) => typeof expected === 'string' && expected.startsWith('!')
  ? String(actual) !== expected.slice(1)
  : String(actual) === String(expected);

export function matches(condition: Condition | undefined, row: Row): boolean {
  if (!condition) return true;
  const expected = Array.isArray(condition.value) ? condition.value : [condition.value];
  return expected.some(value => matchesOne(row[condition.key], value));
}

const STATUS = ['PENDING', 'DISETUJUI', 'DITOLAK', 'BATAL'];

/** Status datang sebagai angka di rincian dan sebagai teks di daftar. */
export function statusText(value: unknown): string {
  return /^[0-3]$/.test(String(value ?? '')) ? STATUS[Number(value)] : String(value ?? '');
}

/** Isi sel tabel seperti web admin asli: kosong menjadi "-", boolean menjadi Aktif/Nonaktif. */
export function cellText(column: Column, row: Row): string {
  if (column.compose) return column.compose(row) || '-';
  const value = row[column.key];
  if (isEmpty(value)) return column.emptyText || '-';
  const option = column.options?.find(item => String(item.value) === String(value));
  if (option) return option.label;
  if (typeof value === 'boolean') return value ? 'Aktif' : 'Nonaktif';
  if (column.date) return formatDate(value, column.time);
  if (column.currency) return formatNumber(value);
  return String(value);
}

export const chipTexts = (column: Column, row: Row) => {
  const value = row[column.key];
  return (Array.isArray(value) ? value : String(value ?? '').split(',')).map(item => String(item).trim()).filter(Boolean);
};

export function statusClass(value: unknown) {
  const text = String(value || '').toUpperCase();
  if (['DISETUJUI', 'ACTIVE', 'SUCCESS'].includes(text)) return 'badge-success';
  return ['DITOLAK', 'BATAL', 'CANCELLED', 'REJECTED', 'FAILED'].includes(text) ? 'badge-danger' : 'badge-warning';
}

/** Isi $kunci pada pesan dengan nilai baris. */
export const fillTemplate = (template: string, row: Row) =>
  template.replace(/\$(\w+)/g, (_, key: string) => String(row[key] ?? ''));

export const fillPath = (template: string, row: Row) =>
  template.replace(/\$(\w+)/g, (_, key: string) => encodeURIComponent(String(row[key] ?? '')));

/** Payload tindakan: "$input" menjadi isian prompt, "$kunci" menjadi nilai baris apa adanya. */
export const fillPayload = (payload: Row | undefined, row: Row, input = ''): Row =>
  Object.fromEntries(Object.entries(payload || {}).map(([key, value]) => [key, value === '$input' ? input : typeof value === 'string' && /^\$\w+$/.test(value) ? row[value.slice(1)] ?? '' : value]));
