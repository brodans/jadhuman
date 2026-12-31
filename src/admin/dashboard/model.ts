import type { IconName } from '../data/icons';
import { adminApi, unwrap } from '../lib/api';
import type { Row } from '../types';

export type Role = 'superadmin' | 'admin-opd' | 'pegawai';
export type StatusKey = 'tepat' | 'terlambat' | 'belum' | 'izin' | 'menunggu' | 'libur';

export type Stat = { key: string; label: string; nilai: number; keterangan?: string; href?: string };
export type Slice = { key: StatusKey; nilai: number; href?: string };
export type Bucket = { jam: string; tepat: number; terlambat: number };
export type Rank = { kode: string; nama: string; wajib: number; hadir: number; belum: number; izin: number; persentase: number | null };
export type Task = { id: string; judul: string; keterangan?: string; status?: string; jumlah?: number; href?: string };
export type DayPoint = { tanggal: string; status: StatusKey; telatMenit?: number; href?: string };
export type TodayInfo = { tanggal: string; href?: string; jadwal?: string; jadwalMasuk?: string; jadwalPulang?: string; masuk?: string; pulang?: string; telatMenit?: number; wajib?: boolean };
export type DashboardFilter = { tanggal: string; bulan?: string; kodeInstansi?: string };

export type Summary = {
  role?: Role;
  filter: DashboardFilter;
  dihitungPada: string;
  berlakuHingga?: string;
  memperbarui?: boolean;
  peringatan?: string[];
  pilihan?: { kode: string; nama: string }[];
  lingkup?: { nama?: string };
  kartu?: Stat[];
  komposisi?: Slice[];
  menunggu?: number;
  sebaranMasuk?: Bucket[];
  rekapOpd?: Rank[];
  rekapOpdTerendah?: Rank[];
  rekapOpdTotal?: number;
  rekapUnor?: Rank[];
  catatanPersentase?: string;
  tindakan?: Task[];
  antrean?: Task[];
  hariIni?: TodayInfo;
  tren?: DayPoint[];
  pengajuan?: Task[];
};

export type DetailStatus = Exclude<StatusKey, 'libur'> | 'tanpa-jadwal';
export type Person = {
  nama: string; nip?: string; instansi?: string; unor?: string; jadwal?: string; status: DetailStatus;
  jadwalMasuk?: string; jadwalPulang?: string; masuk?: string; pulang?: string; belumMasuk?: boolean; belumPulang?: boolean; telatMenit?: number;
};
export type Group = { kode: string; nama: string; jumlah: number };
export type Detail = { kelompok?: Group[]; items?: Person[]; total?: number; status?: Partial<Record<DetailStatus, number>> };

/** Titik awal dialog rincian: dari kartu, status, rentang jam, atau satu OPD/unit. */
export type DetailStart = { label: string; metrik?: string; status?: StatusKey; rentang?: string; kelompok?: { kode: string; nama: string } };

export const STATUS: Record<StatusKey, { label: string; color: string; icon: IconName; glyph: string }> = {
  tepat: { label: 'Tepat waktu', color: 'var(--viz-tepat)', icon: 'check-circle-outline', glyph: '✓' },
  terlambat: { label: 'Terlambat', color: 'var(--viz-terlambat)', icon: 'clock-alert-outline', glyph: '!' },
  belum: { label: 'Belum presensi', color: 'var(--viz-belum)', icon: 'account-alert-outline', glyph: '×' },
  izin: { label: 'Izin / cuti / penugasan', color: 'var(--viz-izin)', icon: 'calendar-account-outline', glyph: '◆' },
  menunggu: { label: 'Belum jatuh tempo', color: 'var(--viz-menunggu)', icon: 'timer-sand', glyph: '·' },
  libur: { label: 'Tidak dijadwalkan', color: 'var(--viz-kosong)', icon: 'minus-circle-outline', glyph: '' },
};

const NUMBER = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
export const num = (value: number | undefined) => NUMBER.format(value || 0);
export const percent = (part: number, whole: number) => whole > 0 ? Math.round(part / whole * 100) : 0;
export const clampPercent = (value: number | null) => Math.min(100, Math.max(0, value ?? 0));
export const clock = (value?: string) => value ? value.slice(11, 16).replace(':', '.') : 'Belum tercatat';
export const longDay = (date: string) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(`${date}T12:00:00+07:00`));

/** Kartu sementara selama data belum ada, agar susunan halaman tidak melompat. */
export function blankStats(role: Role): Stat[] {
  const stat = (key: string, label: string): Stat => ({ key, label, nilai: 0, keterangan: 'Menunggu data' });
  if (role === 'pegawai') return [stat('hadir', 'Hari hadir'), stat('terlambat', 'Terlambat'), stat('izin', 'Izin / cuti / penugasan'), stat('belum', 'Presensi belum lengkap')];
  return [stat('wajib', 'Wajib masuk'), stat('hadir', 'Sudah presensi masuk'), stat('belum', 'Belum presensi'), ...(role === 'admin-opd' ? [stat('terlambat', 'Terlambat')] : []), stat('izin', 'Izin / cuti / penugasan')];
}

/** Porsi kartu terhadap pembandingnya, beserta warnanya. */
export function shareOf(stat: Stat, all: Stat[]): { share?: number; shareLabel?: string; color: string } {
  const valueOf = (key: string) => all.find(item => item.key === key)?.nilai ?? 0;
  const due = valueOf('wajib');
  switch (stat.key) {
    case 'hadir': return { share: percent(stat.nilai, due), shareLabel: 'dari wajib masuk', color: STATUS.tepat.color };
    case 'belum': return { share: percent(stat.nilai, due), shareLabel: 'dari wajib masuk', color: STATUS.belum.color };
    case 'terlambat': return { share: percent(stat.nilai, valueOf('hadir')), shareLabel: 'dari yang sudah masuk', color: STATUS.terlambat.color };
    case 'izin': return { share: percent(stat.nilai, due + stat.nilai), shareLabel: 'dari pegawai terjadwal', color: STATUS.izin.color };
    default: return { color: 'var(--viz-seri-1)' };
  }
}

/** Server menjawab `menghitung` selama ringkasannya belum siap; hasilnya null. */
async function read<T>(path: string, filter: DashboardFilter, params: Row = {}): Promise<T | null> {
  const reply = await adminApi({ path, params: { tanggal: filter.tanggal, kodeInstansi: filter.kodeInstansi, ...params }, timeoutMs: 120_000 });
  return (reply as Row | null)?.menghitung ? null : unwrap(reply) as unknown as T;
}

export const readSummary = (filter: DashboardFilter) => read<Summary>('/dashboard/ringkasan', filter);
export const readDetail = (filter: DashboardFilter, params: Row) => read<Detail>('/dashboard/detail', filter, params);
export const readRanking = (filter: DashboardFilter, params: Row) => read<{ items?: Rank[]; total?: number }>('/dashboard/rekap-opd', filter, params);
