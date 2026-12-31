import { BULAN, formatDate } from '../lib/format';
import type { Row } from '../types';
import { columnHead, columnTable, dashZero, decimal, fileCode, number, officials, part, percent, periodText, rowsOf, rupiah, text, totalRow, type Cell, type ReportColumn, type ReportDef, type ReportTable } from './model';
import { IMAGE_BASE } from './print';

const KABUPATEN = 'PEMERINTAH KABUPATEN PONOROGO';
const STATUS_ALL = [{ value: 'all', label: 'SEMUA' }, { value: 'pns', label: 'PNS' }, { value: 'non_pns', label: 'NON PNS' }];
const STATUS_TPP = STATUS_ALL.slice(1);
const JENIS = [{ value: 'posting', label: 'REKAP TPP POSTING' }, { value: 'non_posting', label: 'REKAP TPP NON POSTING' }];
const labelOf = (options: { value: string; label: string }[], value: unknown) => options.find(option => option.value === value)?.label || options[0].label;

const RANGE = [{ key: 'tanggal1', className: 'lg:col-span-3' }, { key: 'tanggal2', className: 'lg:col-span-3' }] as const;
const PERSON = [{ key: 'idPegawai', className: 'sm:col-span-2 lg:col-span-6' }, ...RANGE] as const;
const officeFilters = (options: typeof STATUS_ALL) => [{ key: 'kodeInstansi' as const, className: 'sm:col-span-2 lg:col-span-4' }, ...RANGE, { key: 'status' as const, className: 'lg:col-span-2', options }];

const officeName = (data: Row) => text(part(data, 'instansi').nama);
const officeFacts = (options: typeof STATUS_ALL) => (data: Row): [string, string][] => [['Unit Kerja', officeName(data)], ['Status Pegawai', labelOf(options, data.status)], ['Jumlah Pegawai', String(rowsOf(data).length)]];
const statusCaption = (options: typeof STATUS_ALL) => (data: Row) => `Status Pegawai: ${labelOf(options, data.status)}`;
const rangeSuffix = (data: Row) => `${text(part(data, 'periode').tanggal1)}_${text(part(data, 'periode').tanggal2)}`;
const officeFile = (prefix: string) => (data: Row) => `${prefix}_${fileCode(part(data, 'instansi').kode, 'instansi')}_${rangeSuffix(data)}`;
const officeQr = (data: Row): Row => ({ kodeInstansi: part(data, 'instansi').kode, tanggal1: part(data, 'periode').tanggal1, tanggal2: part(data, 'periode').tanggal2, status: data.status });

const NAMA: ReportColumn = { key: 'nama', header: 'NAMA', width: 143, align: 'kiri' };
const NIP: ReportColumn = { key: 'nip', header: 'NIP', width: 90, align: 'tengah' };
const JABATAN: ReportColumn = { key: 'jabatan', header: 'JABATAN', width: 120, align: 'kiri' };
const formatted = (format: (value: unknown) => string, align: ReportColumn['align']) => (key: string, header: string, width: number, group?: string): ReportColumn => ({ key, header, width, align, group, value: row => format(row[key]) });

/* ── Kehadiran per ASN ──────────────────────────────────────────────── */

const clock = (value: unknown) => /[T ](\d{2}:\d{2})/.exec(text(value))?.[1] || /^\d{2}:\d{2}/.exec(text(value))?.[0] || '';
const attendance = (row: Row, side: 'Masuk' | 'Pulang'): Cell => {
  const time = clock(row[`absen${side}`]);
  return { text: time, align: 'tengah', mark: !time ? '' : row[`penugasan${side}`] ? 'p' : row[`otomatisAbsen${side}`] ? '' : '*' };
};
const ASN_COLUMNS: ReportColumn[] = [
  { key: 'tanggal', header: 'TANGGAL', width: 50, align: 'kiri', value: row => formatDate(row.tanggal) },
  { key: 'hari', header: 'HARI', width: 48, align: 'tengah' },
  { key: 'jamKerja', header: 'JAM KERJA', width: 88, align: 'tengah' },
  { key: 'masuk', header: 'MASUK', width: 62, align: 'tengah' },
  formatted(dashZero, 'tengah')('telatJam', 'JAM', 40, 'TELAT MASUK'),
  formatted(dashZero, 'tengah')('telatMenit', 'MENIT', 44, 'TELAT MASUK'),
  { key: 'pulang', header: 'PULANG', width: 62, align: 'tengah' },
  formatted(dashZero, 'tengah')('pulangCepatJam', 'JAM', 40, 'PULANG CEPAT'),
  formatted(dashZero, 'tengah')('pulangCepatMenit', 'MENIT', 44, 'PULANG CEPAT'),
  { key: 'keterangan', header: 'KETERANGAN', width: 76, align: 'tengah' },
];
const LATENESS = ['1 menit s.d. < 31 menit', '31 menit s.d. < 61 menit', '61 menit s.d. < 91 menit', '≥ 91 menit'];

const personIdentity = (keys: [string, string][]) => (data: Row): [string, string][] => keys.map(([label, key]) => [label, text(part(data, 'pegawai')[key]) || '-']);
const personQr = (data: Row): Row => ({ idPegawai: part(data, 'pegawai').idPegawai, tanggal1: part(data, 'periode').tanggal1, tanggal2: part(data, 'periode').tanggal2 });
const personFile = (prefix: string) => (data: Row) => `${prefix}_${fileCode(part(data, 'pegawai').nip || part(data, 'pegawai').idPegawai, 'pegawai')}_${rangeSuffix(data)}`;
const personWatermark = () => ({ src: `${IMAGE_BASE}/watermark.png`, label: '', width: '167mm', height: '240mm', opacity: 0.75 });
const ASN_IDENTITY = personIdentity([['Nama', 'nama'], ['NIP', 'nip'], ['Instansi', 'instansi'], ['Jabatan', 'jabatan']]);

export const KEHADIRAN_ASN: ReportDef = {
  path: '/report/rekap-kehadiran-per-asn',
  breadcrumb: 'Rekap Kehadiran per ASN',
  title: 'Laporan Per Periode Kehadiran Pegawai',
  endpoint: '/report/rekap-kehadiran-per-asn',
  filters: [...PERSON],
  gridClass: 'lg:max-w-4xl',
  needs: 'pegawai dan rentang tanggal',
  icon: 'calendar-account-outline',
  heading: () => ['KABUPATEN PONOROGO', 'LAPORAN PER PERIODE KEHADIRAN PEGAWAI'],
  period: periodText,
  facts: ASN_IDENTITY,
  identity: ASN_IDENTITY,
  emptyTable: columnTable(ASN_COLUMNS, []),
  table: data => {
    const table = columnTable(ASN_COLUMNS, rowsOf(data));
    const recap = part(data, 'rekap');
    const total = (key: string): Cell => ({ text: dashZero(recap[key]), align: 'tengah' });
    const blank: Cell = { text: '' };
    rowsOf(data).forEach((row, index) => { table.body[index][3] = attendance(row, 'Masuk'); table.body[index][6] = attendance(row, 'Pulang'); });
    table.foot = [
      [{ text: 'Total', colSpan: 4, align: 'kiri' }, total('totalTelatJam'), total('totalTelatMenit'), blank, total('totalPulangCepatJam'), total('totalPulangCepatMenit'), blank],
      [{ text: 'Jumlah Hari Hadir Pegawai', colSpan: 9, align: 'kiri' }, { text: text(recap.jmlHariHadir ?? 0), align: 'tengah' }],
    ];
    return table;
  },
  sections: data => {
    const recap = part(data, 'rekap');
    const count = (key: string) => String(recap[key] ?? 0);
    return [
      { title: 'Keterlambatan Masuk Kerja', items: LATENESS.map((range, index) => [`-  Terlambat ${range}`, count(`tl${index + 1}`)]) },
      { title: 'Kepulangan Mendahului Jam Kerja', items: LATENESS.map((range, index) => [`-  Pulang Cepat ${range}`, count(`psw${index + 1}`)]) },
      { title: 'Jumlah', items: ([['M', 'jmlM'], ['IS', 'jmlIs'], ['?', 'jmlTdkAbsenMP'], ['IKK', 'jmlIkk'], ['P', 'jmlP'], ['CT', 'jmlCt'], ['DL', 'jmlDl'], ['CS', 'jmlCs'], ['DK', 'jmlDk'], ['CAP', 'jmlCap']] as const).map(([code, key]) => [code, count(key)]) },
      { title: 'Keterangan', items: [['*', 'Libur'], ['IS', 'Izin Sakit'], ['CS', 'Cuti Sakit'], ['CAP', 'Cuti Alasan Penting'], ['TB', 'Tugas Belajar'], ['CT', 'Cuti Tahunan'], ['P', 'Penugasan'], ['IKK', 'Izin Kepentingan Keluarga'], ['H', 'Hadir'], ['M', 'Mangkir/ Alpha'], ['CB', 'Cuti Besar'], ['CM', 'Cuti Melahirkan'], ['DK', 'Diklat'], ['DL', 'Tugas Luar'], ['CLTN', 'Cuti Diluar Tanggungan Negara', true], ['?', 'Tidak Checkout atau Tidak Checkin Dalam 1 hari', true]] },
    ];
  },
  footnote: 'Tanda * berarti absensi bukan hasil generate otomatis, tanda p berarti penugasan.',
  filename: personFile('rekap-kehadiran'),
  printTitle: 'Laporan Per Periode Kehadiran Pegawai',
  sheetName: 'Rekap Kehadiran',
  portrait: true,
  fontSize: 9,
  watermark: personWatermark,
  qrParams: personQr,
};

/* ── Produktivitas per ASN ──────────────────────────────────────────── */

const TUKIN_COLUMNS: ReportColumn[] = [
  { key: 'tanggal', header: 'TANGGAL', width: 73, align: 'tengah', value: row => formatDate(row.tanggal) },
  { key: 'hari', header: 'HARI', width: 88, align: 'tengah' },
  { key: 'weh', header: 'WAKTU EFEKTIF HARIAN MAKSIMAL (WEH)', width: 105, align: 'tengah' },
  { key: 'produktivitas', header: 'WAKTU PRODUKTIVITAS HARIAN', width: 105, align: 'tengah' },
  { key: 'prosentase', header: 'PROSENTASE PRODUKTIVITAS', width: 105, align: 'tengah', value: row => decimal(row.prosentase, 2) },
  { key: 'keterangan', header: 'KETERANGAN', width: 93, align: 'tengah' },
];
const TUKIN_IDENTITY = personIdentity([['Nama', 'nama'], ['NIP', 'nip'], ['Instansi', 'instansi']]);

export const PRODUKTIVITAS_ASN: ReportDef = {
  path: '/report/tukin-perpegawai',
  breadcrumb: 'Rekap Produktivitas per ASN',
  title: 'Laporan Per Periode Produktivitas Pegawai',
  endpoint: '/report/tukin-perpegawai',
  filters: [...PERSON],
  gridClass: 'lg:max-w-4xl',
  needs: 'pegawai dan rentang tanggal',
  icon: 'calendar-account-outline',
  heading: () => ['KABUPATEN PONOROGO', 'LAPORAN PER PERIODE PRODUKTIVITAS PEGAWAI'],
  period: periodText,
  facts: TUKIN_IDENTITY,
  identity: TUKIN_IDENTITY,
  emptyTable: columnTable(TUKIN_COLUMNS, []),
  table: data => {
    const table = columnTable(TUKIN_COLUMNS, rowsOf(data), [[{ text: 'TOTAL', colSpan: 2, align: 'tengah' }, { text: '' }, { text: '' }, { text: decimal(part(data, 'rekap').rataProsentase), align: 'tengah' }, { text: '' }]]);
    rowsOf(data).forEach((row, index) => { if (row.produktivitas && row.otomatis === false) table.body[index][3].mark = '*'; });
    return table;
  },
  sections: () => [{ title: 'Keterangan', wide: true, items: [['H', 'Aktivitas'], ['M', 'Mangkir/ Alpha'], ['*', 'Libur'], ['?', 'Tidak Mengakhiri Aktivitas'], ['IS', 'Izin Sakit'], ['CAP', 'Cuti Alasan Penting'], ['CS', 'Cuti Sakit'], ['CT', 'Cuti Tahunan'], ['CB', 'Cuti Besar'], ['CM', 'Cuti Melahirkan'], ['TB', 'Tugas Belajar'], ['IKK', 'Izin Kepentingan Keluarga'], ['DK', 'Diklat'], ['DL', 'Tugas Luar'], ['P', 'Penugasan'], ['CLTN', 'Cuti Diluar Tanggungan Negara']] }],
  footnote: 'Tanda * berarti absensi bukan hasil generate otomatis.',
  filename: personFile('rekap-produktivitas'),
  printTitle: 'Laporan Per Periode Produktivitas Pegawai',
  sheetName: 'Rekap Produktivitas',
  portrait: true,
  fontSize: 8,
  watermark: personWatermark,
  qrParams: personQr,
};

/* ── Kehadiran Instansi ─────────────────────────────────────────────── */

const days = formatted(dashZero, 'tengah');
const HARI = 'JUMLAH HARI';
const INSTANSI_COLUMNS: ReportColumn[] = [
  number, NAMA, NIP, { ...JABATAN, width: 162 },
  days('kerja', 'KERJA', 50, HARI), days('hadir', 'HADIR', 50, HARI), days('telat', 'TELAT', 50, HARI), days('pulangCepat', 'PULANG CEPAT', 50, HARI),
  days('tanpaKeterangan', 'TANPA KETERANGAN', 74), days('izinSakit', 'IZIN SAKIT', 40), days('izinKepentinganKeluarga', 'IZIN KEPENTINGAN KELUARGA', 71), days('cuti', 'CUTI', 40),
  days('penugasanLuarDaerah', 'PENUGASAN LUAR DAERAH', 60), days('penugasanDalamDaerah', 'PENUGASAN DALAM DAERAH', 60), days('diklat', 'DIKLAT', 40), days('kendalaTeknis', 'KENDALA TEKNIS PRESENSI', 50), days('kehadiranKegiatan', 'KEHADIRAN KEGIATAN', 60),
];

export const KEHADIRAN_INSTANSI: ReportDef = {
  path: '/report/rekap-kehadiran-instansi',
  breadcrumb: 'Rekap Kehadiran Instansi',
  title: 'Laporan Rekapitulasi Per Periode Kehadiran Pegawai',
  endpoint: '/report/rekap-kehadiran-instansi',
  filters: officeFilters(STATUS_ALL),
  needs: 'unit kerja dan rentang tanggal',
  icon: 'domain',
  heading: () => [KABUPATEN, 'LAPORAN REKAPITULASI PER PERIODE KEHADIRAN PEGAWAI'],
  period: periodText,
  subtitle: data => [officeName(data)],
  caption: statusCaption(STATUS_ALL),
  facts: officeFacts(STATUS_ALL),
  emptyTable: columnTable(INSTANSI_COLUMNS, []),
  table: data => columnTable(INSTANSI_COLUMNS, rowsOf(data)),
  signatures: data => [{ ...officials(data)[0], side: 'kanan', titles: ['Ponorogo, ...................................................', 'MENGETAHUI', 'KEPALA SATUAN KERJA'] }],
  filename: officeFile('rekap-kehadiran-instansi'),
  printTitle: 'Laporan Rekapitulasi Per Periode Kehadiran Pegawai',
  sheetName: 'Rekap Kehadiran Instansi',
  qrParams: officeQr,
};

/* ── Kecurangan ─────────────────────────────────────────────────────── */

const FRAUD_COLUMNS: ReportColumn[] = [
  { ...number, width: 24 },
  { key: 'nama', header: 'NAMA PEGAWAI', width: 150, align: 'kiri' },
  { ...NIP, width: 110 },
  { ...JABATAN, width: 140 },
  { key: 'instansi', header: 'INSTANSI', width: 150, align: 'kiri' },
  { key: 'namaLokasi', header: 'NAMA LOKASI', width: 130, align: 'kiri' },
  { key: 'tanggal', header: 'TANGGAL', width: 80, align: 'tengah', value: row => formatDate(row.tanggal, true) },
  { key: 'keterangan', header: 'KETERANGAN', width: 130, align: 'kiri' },
];

export const KECURANGAN: ReportDef = {
  path: '/report/rekap-kecurangan',
  breadcrumb: 'Rekap Kecurangan',
  title: 'Rekapitulasi Kecurangan Fake GPS Kehadiran Pegawai',
  endpoint: '/report/rekap-kecurangan',
  filters: RANGE.map(filter => ({ key: filter.key, className: 'lg:col-span-6' })),
  gridClass: 'lg:max-w-xl',
  needs: 'rentang tanggal',
  icon: 'map-marker-alert',
  heading: () => ['REKAPITULASI KECURANGAN FAKE GPS KEHADIRAN PEGAWAI', 'DI LINGKUNGAN PEMERINTAHAN KABUPATEN PONOROGO'],
  period: periodText,
  caption: data => `Jumlah kejadian: ${rowsOf(data).length}`,
  facts: data => [['Jumlah Kejadian', String(rowsOf(data).length)], ['Jumlah Pegawai', String(new Set(rowsOf(data).map(row => row.nip || row.id)).size)]],
  emptyTable: columnTable(FRAUD_COLUMNS, []),
  table: data => columnTable(FRAUD_COLUMNS, rowsOf(data)),
  photo: { key: 'lampiran', title: 'LAMPIRAN', caption: row => [row.nama, formatDate(row.tanggal, true)].filter(Boolean).join(' · ') },
  filename: data => `rekap-kecurangan_${rangeSuffix(data)}`,
  printTitle: 'Rekapitulasi Kecurangan Fake GPS',
  sheetName: 'Rekap Kecurangan',
  fontSize: 8,
  qrParams: data => ({ tanggal1: part(data, 'periode').tanggal1, tanggal2: part(data, 'periode').tanggal2 }),
};

/* ── Detail Waktu ───────────────────────────────────────────────────── */

const LINE = 'border-slate-200 dark:border-slate-700';
const WEEKEND = 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-300';
const PINNED = [
  { header: 'NO', key: '', width: 22, print: 'tengah', className: 'left-0 w-[48px] min-w-[48px] max-w-[48px] px-2 text-center text-xs text-slate-500 dark:text-slate-400 border-r' },
  { header: 'NIP', key: 'nip', width: 96, print: 'tengah', className: 'left-[48px] w-[160px] min-w-[160px] max-w-[160px] truncate px-3 font-mono text-xs text-slate-700 dark:text-slate-300 border-r' },
  { header: 'NAMA', key: 'nama', width: 150, print: 'kiri', className: 'left-[208px] w-[220px] min-w-[220px] max-w-[220px] truncate px-3 text-sm font-medium text-slate-800 dark:text-slate-100 border-r-2' },
];
const TIME_STYLE = {
  jam: 'text-slate-800 dark:text-slate-100',
  libur: 'bg-slate-100 text-slate-400 dark:bg-slate-900/60 dark:text-slate-500',
  izin: 'bg-amber-50 font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  kosong: 'text-slate-300 dark:text-slate-600',
};
const timeKind = (value: string): keyof typeof TIME_STYLE => !value ? 'kosong' : /^\d{1,2}[:.]\d{2}$/.test(value) ? 'jam' : value.toUpperCase() === 'LIBUR' ? 'libur' : 'izin';

function timeTable(year: number, month: number, dayCount: number, rows: Row[]): ReportTable {
  const calendar = Array.from({ length: dayCount }, (_, index) => ({ day: index + 1, weekend: [0, 6].includes(new Date(year, month - 1, index + 1).getDay()) }));
  const head = `border-b px-2 py-1 text-center font-semibold ${LINE}`;
  const weekendCell = (weekend: boolean): Pick<Cell, 'print' | 'fill'> => weekend ? { print: 'pekan', fill: 'FFF6DEDE' } : {};
  return {
    widths: [...PINNED.map(column => column.width), ...calendar.flatMap(() => [15, 15])],
    head: [
      [
        ...PINNED.map(column => ({ text: column.header, rowSpan: 2, screen: `sticky z-20 border-b bg-slate-50 py-2 !text-xs !font-semibold !text-slate-800 dark:bg-slate-800 dark:!text-slate-200 ${LINE} ${column.className}` })),
        ...calendar.map(({ day, weekend }) => ({ text: String(day), colSpan: 2, screen: `${head} border-r text-xs ${weekend ? WEEKEND : 'text-slate-800 dark:text-slate-200'}`, ...weekendCell(weekend) })),
      ],
      calendar.flatMap(({ weekend }) => ['IN', 'OUT'].map((label, side) => ({ text: label, screen: `${head} text-[10px] uppercase tracking-wide ${side ? 'border-r' : ''} ${weekend ? WEEKEND : 'text-slate-500 dark:text-slate-400'}`, ...weekendCell(weekend) }))),
    ],
    body: rows.map((row, index) => {
      const times = (key: string, position: number) => text(Array.isArray(row[key]) ? row[key][position] : '');
      return [
        ...PINNED.map((column): Cell => ({ text: column.key ? text(row[column.key]) : String(index + 1), align: column.print === 'kiri' ? 'kiri' : 'tengah', screen: `sticky z-10 bg-white py-2 group-hover:bg-slate-50 dark:bg-slate-800 dark:group-hover:bg-slate-700 ${LINE} ${column.className}` })),
        ...calendar.flatMap(({ weekend }, position) => ['masuk', 'keluar'].map((key, side): Cell => {
          const value = times(key, position);
          const kind = timeKind(value);
          return { text: value, align: 'tengah', print: `${kind} ${weekend ? 'pekan' : ''}`, fill: kind === 'libur' ? 'FFEDEDED' : kind === 'izin' ? 'FFF7EFD8' : undefined, screen: `px-2 py-2 text-center text-xs tabular-nums ${side ? 'border-r' : ''} ${LINE} ${TIME_STYLE[kind]} ${weekend && kind !== 'izin' ? 'bg-rose-50/60 dark:bg-rose-950/20' : ''}` };
        })),
      ];
    }),
    foot: [],
  };
}
const monthOf = (data: Row) => { const period = part(data, 'periode'); return { year: Number(period.tahun), month: Number(period.bulan), days: Number(period.jumlahHari) || new Date(Number(period.tahun), Number(period.bulan), 0).getDate() }; };

export const DETAIL_WAKTU: ReportDef = {
  path: '/report/detail-waktu',
  breadcrumb: 'Detail Waktu',
  title: 'Laporan Detail Waktu Kehadiran Pegawai',
  endpoint: '/report/detail-waktu',
  filters: [{ key: 'kodeInstansi', className: 'sm:col-span-2 lg:col-span-5' }, { key: 'bulan', className: 'lg:col-span-3' }, { key: 'tahun', className: 'lg:col-span-2' }, { key: 'status', className: 'lg:col-span-2', options: STATUS_ALL }],
  needs: 'unit kerja, bulan, dan tahun',
  icon: 'calendar-clock',
  heading: () => [KABUPATEN, 'REKAP PRESENSI BULANAN (DETAIL WAKTU)'],
  period: data => `${BULAN[monthOf(data).month - 1] || ''} ${monthOf(data).year}`,
  subtitle: data => [officeName(data)],
  caption: statusCaption(STATUS_ALL),
  facts: officeFacts(STATUS_ALL),
  emptyTable: { widths: PINNED.map(column => column.width), head: columnHead(PINNED.map(column => ({ key: column.key, header: column.header, width: column.width, align: 'tengah' }))), body: [], foot: [] },
  table: data => { const { year, month, days: count } = monthOf(data); return timeTable(year, month, count, rowsOf(data)); },
  legend: [
    { className: TIME_STYLE.jam, sample: '07:15', label: 'Jam absensi' },
    { className: TIME_STYLE.libur, sample: 'LIBUR', label: 'Hari libur' },
    { className: TIME_STYLE.izin, sample: 'CT', label: 'Izin / cuti' },
    { className: TIME_STYLE.kosong, sample: '', label: 'Tidak ada rekaman' },
    { className: 'bg-rose-50 dark:bg-rose-950/30', sample: '', label: 'Akhir pekan' },
  ],
  filename: data => `detail-waktu_${fileCode(part(data, 'instansi').kode, 'instansi')}_${monthOf(data).year}-${String(monthOf(data).month).padStart(2, '0')}`,
  printTitle: 'Rekap Presensi Bulanan (Detail Waktu)',
  sheetName: 'Detail Waktu',
  paper: 'Legal',
  fontSize: 6,
  qrParams: data => ({ kodeInstansi: part(data, 'instansi').kode, tahun: monthOf(data).year, bulan: monthOf(data).month, status: data.status }),
};

/* ── Prosentase ─────────────────────────────────────────────────────── */

const KELAS: ReportColumn = { key: 'kelasJabatan', header: 'KELAS', width: 40, align: 'tengah' };
const GOLONGAN: ReportColumn = { key: 'golongan', header: 'GOLONGAN', width: 48, align: 'tengah' };
const score = formatted(decimal, 'tengah');
const floored = formatted(percent, 'tengah');
const HADIR = 'KEHADIRAN (80%)';
const SKP = 'DISIPLIN PENYAMPAIAN SKP (20%)';
const DISIPLIN_COLUMNS: ReportColumn[] = [
  number, { ...NAMA, width: 90 }, { ...NIP, width: 80 }, { ...JABATAN, width: 63 }, KELAS, GOLONGAN,
  score('skorKeterlambatan', 'KETERLAMBATAN MASUK JAM KERJA', 55, HADIR), score('skorPulangCepat', 'KEPULANGAN MENDAHULUI JAM KERJA', 55, HADIR), score('skorTidakHadirKet', 'TIDAK MASUK DENGAN KETERANGAN', 55, HADIR), score('skorTidakHadirTanpa', 'TIDAK MASUK TANPA KETERANGAN', 55, HADIR), score('skorCuti', 'CUTI', 55, HADIR), floored('prosentaseKehadiran', 'PROSENTASE KEHADIRAN', 55, HADIR),
  score('skp', 'SKP', 55, SKP), score('hukuman', 'HUKUMAN DISIPLIN', 55, SKP), floored('prosentaseSkp', 'PROSENTASE DISIPLIN PENYAMPAIAN SKP', 60, SKP),
  floored('jumlahProsentase', 'JUMLAH PROSENTASE DISIPLIN KERJA', 58),
];
const officeReport = (columns: ReportColumn[]) => ({
  filters: officeFilters(STATUS_TPP),
  needs: 'unit kerja dan rentang tanggal',
  period: periodText,
  subtitle: (data: Row) => [`SKPD : ${officeName(data)}`],
  caption: statusCaption(STATUS_TPP),
  facts: officeFacts(STATUS_TPP),
  emptyTable: columnTable(columns, []),
  table: (data: Row) => columnTable(columns, rowsOf(data)),
  signatures: officials,
  qrParams: officeQr,
  qrSide: 'kiri' as const,
});

export const PROSENTASE_DISIPLIN: ReportDef = {
  ...officeReport(DISIPLIN_COLUMNS),
  path: '/report/prosentase-disiplin-kerja',
  breadcrumb: 'Prosentase Disiplin Kerja',
  title: 'Rekapitulasi Prosentase Disiplin Kerja',
  endpoint: '/report/prosentase-disiplin-kerja',
  icon: 'percent-outline',
  heading: () => ['KABUPATEN PONOROGO', 'REKAPITULASI PROSENTASE DISIPLIN KERJA'],
  filename: officeFile('prosentase-disiplin-kerja'),
  printTitle: 'Rekapitulasi Prosentase Disiplin Kerja',
  sheetName: 'Prosentase Disiplin Kerja',
};

const twoDigits = formatted(value => percent(value, 2), 'tengah');
const PRODUKTIVITAS_COLUMNS: ReportColumn[] = [
  number, { ...NAMA, width: 160 }, { ...NIP, width: 140 }, { ...JABATAN, width: 100 }, { ...KELAS, width: 63 }, { ...GOLONGAN, width: 100 },
  twoDigits('prosentaseProduktivitas', 'PROSENTASE PRODUKTIVITAS KERJA', 88), twoDigits('prosentaseDisiplin', 'PROSENTASE DISIPLIN KERJA', 90), twoDigits('jumlahProsentase', 'JUMLAH TOTAL PROSENTASE DISIPLIN KERJA (40%) DAN PRODUKTIVITAS KERJA (60%)', 137),
];

export const PROSENTASE_PRODUKTIVITAS: ReportDef = {
  ...officeReport(PRODUKTIVITAS_COLUMNS),
  path: '/report/prosentase-produktivitas',
  breadcrumb: 'Prosentase Produktivitas',
  title: 'Rekapitulasi Prosentase Produktivitas Kerja',
  endpoint: '/report/prosentase-produktivitas',
  icon: 'chart-arc',
  heading: () => [KABUPATEN, 'REKAPITULASI PROSENTASE PRODUKTIVITAS KERJA'],
  filename: officeFile('prosentase-produktivitas'),
  printTitle: 'Rekapitulasi Prosentase Produktivitas Kerja',
  sheetName: 'Prosentase Produktivitas',
};

/* ── Pembayaran TPP ─────────────────────────────────────────────────── */

const money = formatted(rupiah, 'kanan');
/** Kolom pembayaran TPP; dipakai juga oleh cetakan Posting. */
export const TPP_COLUMNS: ReportColumn[] = [
  number, { ...NAMA, width: 149 }, { ...NIP, width: 99 }, { key: 'rekening', header: 'NO REKENING', width: 72, align: 'tengah' }, { key: 'npwp', header: 'NPWP', width: 110, align: 'tengah' },
  money('nominalBk', 'BESARAN TPP BK MAKSIMAL', 104), money('nominalPk', 'BESARAN TPP PK MAKSIMAL', 104), floored('jumlahProsentase', 'PROSENTASE KEHADIRAN DAN PRODUKTIVITAS', 85),
  money('penerimaanBk', 'BESARAN PENERIMAAN BEBAN KERJA', 91), money('penerimaanPk', 'BESARAN PENERIMAAN PRESTASI KERJA', 91), money('totalSblmPajak', 'TOTAL BK DAN PK SEBELUM PAJAK', 101), money('totalPajak', 'PAJAK (PPH 21)', 80), money('potIwp', 'POTONGAN IWP (1%)', 80), money('bpjs', 'POTONGAN BPJS (4%)', 84), money('totalDiterima', 'JUMLAH TOTAL YANG DITERIMA', 97),
];
const SIGN: ReportColumn = { key: 'tandaTangan', header: 'TANDA TANGAN', width: 111, align: 'tengah' };
const TPP_TOTALS = ['nominalBk', 'nominalPk', 'penerimaanBk', 'penerimaanPk', 'totalSblmPajak', 'totalPajak', 'potIwp', 'bpjs', 'totalDiterima'];
const totalsOf = (keys: string[], data: Row): Row => Object.fromEntries(keys.map(key => [key, part(data, 'total')[key] ?? 0]));
export const tppTable = (data: Row, columns = TPP_COLUMNS) => columnTable(columns, rowsOf(data), [totalRow(columns, 5, totalsOf(TPP_TOTALS, data))]);
const unposted = (data: Row) => data.varian === 'belum-posting';

export const PEMBAYARAN_TPP: ReportDef = {
  ...officeReport([...TPP_COLUMNS, SIGN]),
  path: '/report/laporan-pembayaran-tpp',
  breadcrumb: 'Pembayaran TPP',
  title: 'Rekapitulasi Penerimaan TPP Beban Kerja dan Prestasi Kerja',
  endpoint: '/report/laporan-pembayaran-tpp',
  icon: 'cash-multiple',
  heading: data => [KABUPATEN, `REKAPITULASI PENERIMAAN TPP BEBAN KERJA DAN TPP PRESTASI KERJA${data.varian === 'non-pns' ? ' NON PNS' : ''}`],
  subtitle: data => [`OPD/UNIT KERJA : ${officeName(data)}`],
  table: data => unposted(data)
    ? tppTable({ ...data, items: rowsOf(data).map(row => ({ ...row, nip: '', rekening: '' })) })
    : tppTable(data, [...TPP_COLUMNS, SIGN]),
  badge: data => unposted(data) ? { tone: 'warning', icon: 'alert-outline', label: 'BELUM POSTING' } : data.varian === 'posting' ? { tone: 'success', icon: 'check-circle-outline', label: 'Sudah Diposting' } : null,
  note: (_, data) => data && unposted(data) ? { icon: 'information-outline', text: 'Periode ini belum diposting: cetakan diberi watermark, NIP dan nomor rekening dikosongkan.' } : null,
  signatures: data => unposted(data) ? [] : officials(data),
  watermark: data => unposted(data) ? { src: `${IMAGE_BASE}/blm_posting.png`, label: 'BELUM POSTING', width: '55%', height: '78%', opacity: 0.55 } : null,
  qrParams: data => unposted(data) ? null : officeQr(data),
  filename: data => `${officeFile('pembayaran-tpp')(data)}${unposted(data) ? '_belum-posting' : ''}`,
  printTitle: 'Rekapitulasi Penerimaan TPP',
  sheetName: 'Pembayaran TPP',
};

const ALL_COLUMNS: ReportColumn[] = [
  number, { key: 'instansi', header: 'NAMA SKPD', width: 150, align: 'kiri' }, { ...NAMA, header: 'NAMA PEGAWAI', width: 140 }, { ...NIP, header: 'NIP PEGAWAI', width: 89 }, { ...JABATAN, width: 72 },
  { key: 'eselon', header: 'ESELON', width: 39, align: 'tengah' }, KELAS, { ...GOLONGAN, header: 'GOL', width: 31 }, { key: 'rekening', header: 'NO REKENING', width: 69, align: 'tengah' }, { key: 'npwp', header: 'NPWP', width: 70, align: 'tengah' },
  money('nominalBk', 'BESARAN MAKSIMAL TPP BK', 85), money('nominalPk', 'BESARAN MAKSIMAL TPP PK', 85),
  { ...money('jumlahMaksimal', 'JUMLAH BESARAN MAKSIMAL TPP BK DAN PK', 85), value: row => rupiah(Number(row.nominalBk || 0) + Number(row.nominalPk || 0)) },
  floored('jumlahProsentase', 'JUMLAH PROSENTASE', 60), money('penerimaanBk', 'PENERIMAAN TPP BK SEBELUM PAJAK', 85), money('penerimaanPk', 'PENERIMAAN TPP PK SEBELUM PAJAK', 85), money('totalSblmPajak', 'JUMLAH TPP BK DAN PK SEBELUM PAJAK', 85), money('totalPajak', 'PAJAK (PPH 21)', 75), money('bpjs', 'BPJS', 75), money('totalDiterima', 'PENERIMAAN TPP BK DAN PK', 97),
];
const ALL_TOTALS = ['nominalBk', 'nominalPk', 'jumlahMaksimal', 'penerimaanBk', 'penerimaanPk', 'totalSblmPajak', 'totalPajak', 'bpjs', 'totalDiterima'];

export const PEMBAYARAN_SEMUA: ReportDef = {
  path: '/report/laporan-pembayaran-tpp-all',
  breadcrumb: 'Pembayaran semua Unit Kerja',
  title: 'Daftar Pembayaran TPP Semua OPD',
  endpoint: '/report/laporan-pembayaran-tpp-all',
  timeoutMs: 300_000,
  filters: [...RANGE, { key: 'jenis', className: 'sm:col-span-2 lg:col-span-4', options: JENIS }, { key: 'status', className: 'lg:col-span-2', options: STATUS_TPP }],
  needs: 'rentang tanggal',
  icon: 'account-cash',
  heading: data => [KABUPATEN, data.varian === 'posting' ? 'DAFTAR PEMBAYARAN TPP POSTING SEMUA OPD' : 'DAFTAR PEMBAYARAN TPP SEMUA OPD'],
  period: periodText,
  caption: data => `${labelOf(JENIS, data.jenis)} — Status Pegawai: ${labelOf(STATUS_TPP, data.status)} — ${Number(data.jumlahOpd || 0)} OPD`,
  facts: data => [['Jenis Rekap', labelOf(JENIS, data.jenis)], ['Status Pegawai', labelOf(STATUS_TPP, data.status)], ['Jumlah OPD', String(Number(data.jumlahOpd || 0))], ['Jumlah Pegawai', String(rowsOf(data).length)]],
  emptyTable: columnTable(ALL_COLUMNS, []),
  table: data => columnTable(ALL_COLUMNS, rowsOf(data), [totalRow(ALL_COLUMNS, 10, totalsOf(ALL_TOTALS, data))]),
  badge: data => data.varian === 'posting' ? { tone: 'success', icon: 'check-circle-outline', label: 'Dari Arsip Posting' } : { tone: 'warning', icon: 'calculator', label: 'Dihitung Langsung' },
  note: query => query.jenis === 'non_posting' ? { icon: 'timer-sand', text: 'Rekap non posting dihitung langsung untuk seluruh OPD; satu bulan penuh bisa memakan lebih dari satu menit.' } : null,
  filename: data => `pembayaran-tpp-semua-opd_${text(data.varian) || text(data.jenis)}_${rangeSuffix(data)}`,
  printTitle: 'Daftar Pembayaran TPP Semua OPD',
  sheetName: 'TPP Semua OPD',
  fontSize: 6,
};
