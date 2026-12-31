import type { IconName } from '../data/icons';
import { formatDate, isEmpty } from '../lib/format';
import type { Row } from '../types';

export type Align = 'kiri' | 'tengah' | 'kanan';

/** Satu sel tabel laporan; dipakai bersama oleh layar, cetakan, dan Excel. */
export type Cell = {
  text: string;
  align?: Align;
  colSpan?: number;
  rowSpan?: number;
  /** Tanda kecil di belakang jam ("*" atau "p"). */
  mark?: string;
  /** Kelas tambahan pada cetakan. */
  print?: string;
  /** Kelas pengganti pada layar. */
  screen?: string;
  /** Warna latar pada Excel (ARGB). */
  fill?: string;
};

export type ReportTable = { widths: number[]; head: Cell[][]; body: Cell[][]; foot: Cell[][] };
export type Signature = { titles: string[]; name: string; rank: string; nip: string; side: 'kiri' | 'kanan' };

export type ReportQuery = { kodeInstansi: string; idPegawai: string; tanggal1: string; tanggal2: string; tahun: string; bulan: string; status: string; jenis: string };
export type FilterKey = keyof ReportQuery;

export type ReportDef = {
  /** Alamat halaman pada web-new, untuk hak akses cetak dan ekspor. */
  path: string;
  breadcrumb: string;
  title: string;
  endpoint: string;
  timeoutMs?: number;
  filters: { key: FilterKey; className: string; options?: { value: string; label: string }[] }[];
  gridClass?: string;
  /** Yang harus dipilih, mis. "unit kerja dan rentang tanggal". */
  needs: string;
  icon: IconName;
  heading: (data: Row) => string[];
  period: (data: Row) => string;
  /** Baris di bawah periode pada kop: teks tebal lalu teks kecil. */
  subtitle?: (data: Row) => string[];
  caption?: (data: Row) => string;
  facts: (data: Row) => [label: string, value: string][];
  /** Identitas berbaris pada kop laporan perorangan. */
  identity?: (data: Row) => [label: string, value: string][];
  table: (data: Row) => ReportTable;
  /** Judul kolom sebelum data dimuat. */
  emptyTable: ReportTable;
  signatures?: (data: Row) => Signature[];
  city?: string;
  badge?: (data: Row) => { tone: 'success' | 'warning'; icon: IconName; label: string } | null;
  note?: (query: ReportQuery, data: Row | null) => { icon: IconName; text: string } | null;
  /** Ringkasan di bawah tabel, pada layar dan cetakan. */
  sections?: (data: Row) => { title: string; wide?: boolean; items: [code: string, text: string, wide?: boolean][] }[];
  footnote?: string;
  filename: (data: Row) => string;
  printTitle: string;
  sheetName: string;
  paper?: 'A4' | 'Legal';
  portrait?: boolean;
  fontSize?: number;
  watermark?: (data: Row) => { src: string; label: string; width: string; height: string; opacity: number } | null;
  /** Kode QR menuju laporan yang sama di web admin resmi. */
  qrParams?: (data: Row) => Row | null;
  qrSide?: 'kiri' | 'kanan';
  screenCell?: string;
  legend?: { className: string; sample: string; label: string }[];
  /** Kolom berisi nama berkas foto bukti. */
  photo?: { key: string; title: string; caption: (row: Row) => string };
};

export const rowsOf = (data: Row | null): Row[] => Array.isArray(data?.items) ? data.items as Row[] : [];
export const part = (data: Row | null, key: string): Row => {
  const value = data?.[key];
  return typeof value === 'object' && value !== null ? value as Row : {};
};
export const text = (value: unknown) => isEmpty(value) ? '' : String(value);

export const rupiah = (value: unknown) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(Number(value || 0)));
export const decimal = (value: unknown, minimumFractionDigits = 0) => new Intl.NumberFormat('id-ID', { minimumFractionDigits, maximumFractionDigits: 2 }).format(Number(value || 0));
/** Prosentase tidak pernah ditampilkan di bawah nol. */
export const percent = (value: unknown, minimumFractionDigits = 0) => decimal(Math.max(0, Number(value || 0)), minimumFractionDigits);
export const dashZero = (value: unknown) => Number(value || 0) === 0 ? '-' : String(Math.round(Number(value)));

export const periodText = (data: Row) => {
  const period = part(data, 'periode');
  return `${formatDate(period.tglMulai || period.tanggal1)} s/d ${formatDate(period.tglSelesai || period.tanggal2)}`;
};

export type ReportColumn = { key: string; header: string; width: number; align: Align; group?: string; value?: (row: Row, index: number) => string };

/** Kepala tabel satu atau dua tingkat dari daftar kolom. */
export function columnHead(columns: ReportColumn[]): Cell[][] {
  if (!columns.some(column => column.group)) return [columns.map(column => ({ text: column.header }))];
  const seen = new Set<string>();
  const top: Cell[] = [];
  for (const { group, header } of columns) {
    if (!group) top.push({ text: header, rowSpan: 2 });
    else if (!seen.has(group)) {
      seen.add(group);
      top.push({ text: group, colSpan: columns.filter(column => column.group === group).length });
    }
  }
  return [top, columns.filter(column => column.group).map(column => ({ text: column.header }))];
}

export function columnTable(columns: ReportColumn[], rows: Row[], foot: Cell[][] = []): ReportTable {
  return {
    widths: columns.map(column => column.width),
    head: columnHead(columns),
    body: rows.map((row, index) => columns.map(column => ({ text: column.value ? column.value(row, index) : text(row[column.key]), align: column.align }))),
    foot,
  };
}

export const number: ReportColumn = { key: 'nomor', header: 'NO', width: 20, align: 'tengah', value: (_, index) => String(index + 1) };

/** Baris JUMLAH KESELURUHAN: beberapa kolom pertama digabung menjadi judul. */
export const totalRow = (columns: ReportColumn[], span: number, total: Row): Cell[] => [
  { text: 'JUMLAH KESELURUHAN', colSpan: span, align: 'kiri' },
  ...columns.slice(span).map((column): Cell => ({ text: column.key in total ? rupiah(total[column.key]) : '', align: 'kanan' })),
];

export function officials(data: Row): Signature[] {
  const office = part(data, 'instansi');
  const make = (side: Signature['side'], title: unknown, suffix: string): Signature => ({ side, titles: [text(title)], name: text(office[`nama${suffix}`]), rank: text(office[`pangkat${suffix}`]), nip: office[`nip${suffix}`] ? `NIP. ${office[`nip${suffix}`]}` : 'NIP.' });
  return [make('kiri', office.jabatanAnggaran, 'Anggaran'), make('kanan', office.instansiTtd, 'Ttd')];
}

export const fileCode = (value: unknown, fallback: string) => (text(value) || fallback).replace(/[^A-Za-z0-9]+/g, '');
