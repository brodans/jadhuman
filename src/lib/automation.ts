/**
 * Automation - client-side types and Firestore store for JADHUMAN.
 * Supports multi-account presensi & produktifitas presets executed by GitHub Actions cron.
 */
import { db } from './firebase';
import {
  collection, doc, getDoc, getDocs, setDoc, deleteDoc,
  serverTimestamp, writeBatch,
} from 'firebase/firestore';

// ─── Types ───────────────────────────────────────────────────────────────────

export type HariKerja = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 Minggu
export type AutomationKind = 'presensi' | 'produktifitas';
export type PresensiTipe = 'presensi';
export type ProduktifitasTipe = 'mulai_tupoksi' | 'mulai_non_tupoksi';

export interface AutomationAccount {
  id: string; // doc id, stable
  label: string;
  idPegawai: string;
  nip: string;
  nama: string;
  deviceId: string; // sim_serial / imei / emei
  latitude: string;
  longitude: string;
  idLokasi: string;
  kodeInstansi: string;
  kodeUnor: string;
  workMode: string; // default '1'
  versi: string; // default '2.0.0'
  bedgenumber: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AutomationLocation {
  id: string;
  accountId: string; // '' = shared/global
  nama: string;
  latitude: number;
  longitude: number;
  createdAt: number;
}

export interface AutomationStockPhoto {
  id: string;
  nama: string;
  dataUrl: string; // small JPEG data URL
  dibuatPada: number;
}

export interface AutoProduktifitasItem {
  tipe: ProduktifitasTipe;
  idTupoksi?: string;
  namaTupoksi?: string;
  tugas?: string;
  keterangan?: string;
}

export interface PresensiPresetConfig {
  lokasiIds: string[];
  stockFotoIds: string[];
  /** 0-3 aktivitas produktivitas yang otomatis dimulai setelah presensi sukses */
  autoProduktifitas?: AutoProduktifitasItem[];
}

export interface ProduktifitasPresetConfig {
  tipe: ProduktifitasTipe;
  idTupoksi?: string;
  namaTupoksi?: string;
  tugas?: string;
  keterangan?: string;
}

export interface AutomationPreset {
  id: string;
  accountId: string;
  kind: AutomationKind;
  nama: string;
  tipe: PresensiTipe | ProduktifitasTipe;
  jamMulai: string; // HH:MM WIB
  jamSelesai: string; // HH:MM WIB
  hariAktif: HariKerja[];
  aktif: boolean;
  presensi?: PresensiPresetConfig;
  produktifitas?: ProduktifitasPresetConfig;
  createdAt: number;
  updatedAt: number;
}

export interface AutomationLog {
  id: string;
  accountId: string;
  presetId: string;
  presetNama: string;
  accountLabel: string;
  kind: AutomationKind;
  tipe: string;
  tanggal: string; // YYYY-MM-DD WIB
  status: 'success' | 'failed' | 'skipped';
  message: string;
  detail?: string;
  executedAt: number;
  trigger: 'cron' | 'manual';
}

export interface AutomationRuntime {
  key: string; // `${accountId}__${presetId}__${tanggal}`
  accountId: string;
  presetId: string;
  tanggal: string;
  randomTime: string; // HH:MM
  executed: boolean;
  executedAt?: number;
  status?: 'success' | 'failed' | 'skipped';
  message?: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

export const COLL_ACCOUNTS = 'automation_accounts';
export const COLL_PRESETS = 'automation_presets';
export const COLL_LOCATIONS = 'automation_locations';
export const COLL_PHOTOS = 'automation_stock_photos';
export const COLL_LOGS = 'automation_logs';
export const COLL_RUNTIME = 'automation_runtime';
export const COLL_META = 'automation_meta';

export const LABEL_HARI: Record<HariKerja, string> = { 0: 'Min', 1: 'Sen', 2: 'Sel', 3: 'Rab', 4: 'Kam', 5: 'Jum', 6: 'Sab' };
export const URUTAN_HARI: HariKerja[] = [1, 2, 3, 4, 5, 6, 0];

export function makeId(prefix = 'id'): string {
  try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`; } catch {}
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeDocId(raw: string): string {
  return String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || makeId('doc');
}

export function getTodayWIB(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function getNowWIBHHMM(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return `${String(wib.getUTCHours()).padStart(2, '0')}:${String(wib.getUTCMinutes()).padStart(2, '0')}`;
}

export function getWIBDay(): HariKerja {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.getUTCDay() as HariKerja;
}

function toMenit(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return -1;
  const h = Number(m[1]), mm = Number(m[2]);
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return -1;
  return h * 60 + mm;
}

export function dalamRentang(jamMulai: string, jamSelesai: string, sekarang: string): boolean {
  const a = toMenit(jamMulai), b = toMenit(jamSelesai), c = toMenit(sekarang);
  if (a < 0 || b < 0 || c < 0) return false;
  if (a <= b) return c >= a && c <= b;
  return c >= a || c <= b;
}

export function waktuAcakDeterministik(presetId: string, tanggal: string, jamMulai: string, jamSelesai: string): string | null {
  const a = toMenit(jamMulai), b = toMenit(jamSelesai);
  if (a < 0 || b < 0 || !tanggal) return null;
  const durasi = (b - a + 1440) % 1440;
  const seed = `${presetId}:${tanggal}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const menit = (a + ((hash >>> 0) % (durasi + 1))) % 1440;
  return `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(menit % 60).padStart(2, '0')}`;
}

export function waktuAcakSudahTiba(presetId: string, tanggal: string, jamMulai: string, jamSelesai: string, sekarang: string): boolean {
  const a = toMenit(jamMulai), b = toMenit(jamSelesai), c = toMenit(sekarang);
  const target = waktuAcakDeterministik(presetId, tanggal, jamMulai, jamSelesai);
  if (a < 0 || b < 0 || c < 0 || !target) return false;
  const durasi = (b - a + 1440) % 1440;
  const berjalan = (c - a + 1440) % 1440;
  const targetBerjalan = (toMenit(target) - a + 1440) % 1440;
  return berjalan <= durasi && berjalan >= targetBerjalan;
}

// ─── Accounts ────────────────────────────────────────────────────────────────

export async function listAutomationAccounts(): Promise<AutomationAccount[]> {
  const snap = await getDocs(collection(db, COLL_ACCOUNTS));
  const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as AutomationAccount[];
  return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveAutomationAccount(data: Omit<AutomationAccount, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<AutomationAccount> {
  const now = Date.now();
  const id = data.id ? sanitizeDocId(data.id) : sanitizeDocId(`acc_${data.idPegawai || makeId('acc')}`);
  const ref = doc(db, COLL_ACCOUNTS, id);
  const existing = await getDoc(ref);
  const prev = existing.exists() ? (existing.data() as any) : {};
  const payload: AutomationAccount = {
    id,
    label: String(data.label || data.nama || data.nip || 'Akun').trim(),
    idPegawai: String(data.idPegawai || '').trim(),
    nip: String(data.nip || '').trim(),
    nama: String(data.nama || '').trim(),
    deviceId: String(data.deviceId || '').trim(),
    latitude: String(data.latitude || '').trim(),
    longitude: String(data.longitude || '').trim(),
    idLokasi: String(data.idLokasi || '').trim(),
    kodeInstansi: String(data.kodeInstansi || '').trim(),
    kodeUnor: String(data.kodeUnor || '').trim(),
    workMode: String(data.workMode || '1').trim(),
    versi: String(data.versi || '2.0.0').trim(),
    bedgenumber: String(data.bedgenumber || data.deviceId || '').trim(),
    enabled: data.enabled !== false,
    createdAt: Number(prev.createdAt || now),
    updatedAt: now,
  };
  await setDoc(ref, { ...payload, _server: serverTimestamp() }, { merge: true });
  return payload;
}

export async function deleteAutomationAccount(accountId: string): Promise<void> {
  await deleteDoc(doc(db, COLL_ACCOUNTS, accountId));
  // best-effort cleanup of presets for this account
  const presets = await listAutomationPresets(accountId);
  await Promise.all(presets.map(p => deleteDoc(doc(db, COLL_PRESETS, p.id))));
}

// ─── Locations ───────────────────────────────────────────────────────────────

export async function listAutomationLocations(accountId?: string): Promise<AutomationLocation[]> {
  const snap = await getDocs(collection(db, COLL_LOCATIONS));
  let items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as AutomationLocation[];
  if (accountId) items = items.filter(l => !l.accountId || l.accountId === accountId);
  return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveAutomationLocation(data: Omit<AutomationLocation, 'id' | 'createdAt'> & { id?: string }): Promise<AutomationLocation> {
  const id = data.id ? sanitizeDocId(data.id) : makeId('loc');
  const payload: AutomationLocation = {
    id,
    accountId: String(data.accountId || ''),
    nama: String(data.nama || '').trim(),
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    createdAt: Date.now(),
  };
  await setDoc(doc(db, COLL_LOCATIONS, id), { ...payload, _server: serverTimestamp() }, { merge: true });
  return payload;
}

export async function deleteAutomationLocation(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_LOCATIONS, id));
}

// ─── Stock Photos ────────────────────────────────────────────────────────────

export async function listAutomationPhotos(): Promise<AutomationStockPhoto[]> {
  const snap = await getDocs(collection(db, COLL_PHOTOS));
  const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as AutomationStockPhoto[];
  return items.sort((a, b) => (b.dibuatPada || 0) - (a.dibuatPada || 0));
}

export async function saveAutomationPhoto(data: Omit<AutomationStockPhoto, 'id' | 'dibuatPada'> & { id?: string }): Promise<AutomationStockPhoto> {
  const id = data.id ? sanitizeDocId(data.id) : makeId('photo');
  const payload: AutomationStockPhoto = {
    id,
    nama: String(data.nama || 'Foto').trim().slice(0, 80),
    dataUrl: String(data.dataUrl || ''),
    dibuatPada: Date.now(),
  };
  await setDoc(doc(db, COLL_PHOTOS, id), { ...payload, _server: serverTimestamp() }, { merge: true });
  return payload;
}

export async function deleteAutomationPhoto(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_PHOTOS, id));
}

// ─── Presets ─────────────────────────────────────────────────────────────────

export async function listAutomationPresets(accountId?: string): Promise<AutomationPreset[]> {
  const snap = await getDocs(collection(db, COLL_PRESETS));
  let items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as AutomationPreset[];
  if (accountId) items = items.filter(p => p.accountId === accountId);
  return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveAutomationPreset(data: Omit<AutomationPreset, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<AutomationPreset> {
  const now = Date.now();
  const id = data.id ? sanitizeDocId(data.id) : makeId('preset');
  const ref = doc(db, COLL_PRESETS, id);
  const existing = await getDoc(ref);
  const prev = existing.exists() ? (existing.data() as any) : {};
  const payload: AutomationPreset = {
    id,
    accountId: String(data.accountId),
    kind: data.kind,
    nama: String(data.nama || 'Preset').trim(),
    // Presensi tidak lagi punya sub-tipe datang/pulang/custom: jenis presensi
    // ditentukan dari jam server, sedangkan nama & jadwal diatur bebas di preset.
    tipe: data.kind === 'presensi' ? 'presensi' : data.tipe,
    jamMulai: String(data.jamMulai || '07:00'),
    jamSelesai: String(data.jamSelesai || '09:00'),
    hariAktif: Array.isArray(data.hariAktif) ? data.hariAktif.map(Number) as HariKerja[] : [1,2,3,4,5],
    aktif: data.aktif !== false,
    presensi: data.kind === 'presensi' ? {
      lokasiIds: Array.isArray(data.presensi?.lokasiIds) ? data.presensi!.lokasiIds.map(String) : [],
      stockFotoIds: Array.isArray(data.presensi?.stockFotoIds) ? data.presensi!.stockFotoIds.map(String) : [],
      autoProduktifitas: Array.isArray(data.presensi?.autoProduktifitas)
        ? data.presensi!.autoProduktifitas.slice(0, 3).map((a: any) => ({
            tipe: (a?.tipe === 'mulai_non_tupoksi' ? 'mulai_non_tupoksi' : 'mulai_tupoksi') as ProduktifitasTipe,
            idTupoksi: a?.idTupoksi ? String(a.idTupoksi) : '',
            namaTupoksi: a?.namaTupoksi ? String(a.namaTupoksi) : '',
            tugas: a?.tugas ? String(a.tugas) : '',
            keterangan: a?.keterangan ? String(a.keterangan) : '',
          }))
        : [],
    } : undefined,
    produktifitas: data.kind === 'produktifitas' ? {
      tipe: (data.produktifitas?.tipe || 'mulai_tupoksi') as ProduktifitasTipe,
      idTupoksi: data.produktifitas?.idTupoksi ? String(data.produktifitas.idTupoksi) : '',
      namaTupoksi: data.produktifitas?.namaTupoksi ? String(data.produktifitas.namaTupoksi) : '',
      tugas: data.produktifitas?.tugas ? String(data.produktifitas.tugas) : '',
      keterangan: data.produktifitas?.keterangan ? String(data.produktifitas.keterangan) : '',
    } : undefined,
    createdAt: Number(prev.createdAt || now),
    updatedAt: now,
  };
  await setDoc(ref, { ...payload, _server: serverTimestamp() }, { merge: true });
  return payload;
}

export async function deleteAutomationPreset(id: string): Promise<void> {
  await deleteDoc(doc(db, COLL_PRESETS, id));
}

// ─── Logs ────────────────────────────────────────────────────────────────────

export async function listAutomationLogs(max = 100): Promise<AutomationLog[]> {
  // Avoid composite index requirement: fetch and sort client-side
  const snap = await getDocs(collection(db, COLL_LOGS));
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as AutomationLog[];
  return items
    .filter(l => !l.executedAt || l.executedAt >= cutoff)
    .sort((a, b) => (b.executedAt || 0) - (a.executedAt || 0))
    .slice(0, max);
}

export async function clearAutomationLogs(): Promise<void> {
  const snap = await getDocs(collection(db, COLL_LOGS));
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}

// ─── Meta / scheduler toggle ─────────────────────────────────────────────────

export async function getAutomationMeta(): Promise<{ schedulerEnabled: boolean; lastRunAt?: number; lastRunSummary?: string }> {
  const ref = doc(db, COLL_META, 'global');
  const snap = await getDoc(ref);
  if (!snap.exists()) return { schedulerEnabled: true };
  const d = snap.data() as any;
  return {
    schedulerEnabled: d.schedulerEnabled !== false,
    lastRunAt: d.lastRunAt ? Number(d.lastRunAt) : undefined,
    lastRunSummary: d.lastRunSummary ? String(d.lastRunSummary) : undefined,
  };
}

export async function setSchedulerEnabled(enabled: boolean): Promise<void> {
  await setDoc(doc(db, COLL_META, 'global'), { schedulerEnabled: !!enabled, updatedAt: Date.now(), _server: serverTimestamp() }, { merge: true });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function formatHariAktif(hari: HariKerja[]): string {
  if (!hari || hari.length === 0) return '-';
  return URUTAN_HARI.filter(h => hari.includes(h)).map(h => LABEL_HARI[h]).join(', ');
}

export function tipeLabel(kind: AutomationKind, tipe: string): string {
  if (kind === 'presensi') return 'Presensi';
  if (tipe === 'mulai_tupoksi') return 'Mulai Tupoksi';
  if (tipe === 'mulai_non_tupoksi') return 'Mulai Non-Tupoksi';
  return tipe;
}
