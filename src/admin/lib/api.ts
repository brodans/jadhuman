import { loadWebNewSession, webnewApi } from '../../lib/webnewApi';
import { normalizeWebNewList } from '../../lib/webnewList';
import type { Row } from '../types';

type Request = {
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  params?: Row;
  payload?: unknown;
  timeoutMs?: number;
  file?: { dataUrl: string; name: string; type: string; field: string; extra?: Record<string, string> };
};

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);

export const errorMessage = (error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.') =>
  error instanceof Error && error.message ? error.message : fallback;

/** Semua panggilan Fitur Admin lewat proxy web-new yang sudah ada, memakai token sesi web admin. */
export async function adminApi(request: Request): Promise<unknown> {
  const { file, ...rest } = request;
  const response: unknown = await webnewApi({
    ...rest,
    method: request.method || 'GET',
    token: loadWebNewSession()?.token,
    keepSessionOnForbidden: true,
    ...(file ? { fileBase64: file.dataUrl, fileName: file.name, fileContentType: file.type, fieldName: file.field, fileFields: file.extra } : {}),
  });
  if (isRow(response) && response.success === false) {
    throw new Error(String(response.message || response.error || 'Permintaan ditolak server.'));
  }
  if (request.method && request.method !== 'GET') clearLookupCache();
  return response;
}

/** Isi `data` dari balasan server, atau balasan itu sendiri bila tidak dibungkus. */
export function unwrap(response: unknown): Row {
  if (!isRow(response)) return {};
  return isRow(response.data) ? response.data : response;
}

export function messageOf(response: unknown, fallback: string): string {
  return isRow(response) && typeof response.message === 'string' && response.message ? response.message : fallback;
}

export async function listRows(path: string, params: Row = {}, timeoutMs?: number): Promise<{ items: Row[]; total: number; summary: Row; raw: unknown }> {
  const raw = await adminApi({ path, params, timeoutMs });
  const normalized = normalizeWebNewList(raw);
  const items = normalized.items as Row[];
  const meta = isRow(raw) && isRow(raw.meta) ? raw.meta : {};
  const total = Number(meta.totalItems ?? meta.total ?? meta.totalData ?? normalized.total ?? items.length);
  return { items, total: Number.isFinite(total) ? total : items.length, summary: isRow(raw) && isRow(raw.summary) ? raw.summary : {}, raw };
}

export const pagingParams = (page: number, pageSize: number): Row => ({ pageNumber: page, page, pageSize, limit: pageSize });

export async function readRow(path: string): Promise<Row> {
  return unwrap(await adminApi({ path }));
}

const LOOKUP_PAGE = 500;
const LOOKUP_MAX = 5000;
const LOOKUP_TTL_MS = 5 * 60_000;
const lookupCache = new Map<string, { at: number; rows: Promise<Row[]> }>();

function clearLookupCache() {
  lookupCache.clear();
}

/** Seluruh baris data referensi (dibagi per halaman di server), disimpan sebentar di memori. */
export function lookupRows(endpoint: string, params: Row = {}): Promise<Row[]> {
  const key = JSON.stringify([loadWebNewSession()?.token, endpoint, params]);
  const cached = lookupCache.get(key);
  if (cached && Date.now() - cached.at < LOOKUP_TTL_MS) return cached.rows;
  const rows = (async () => {
    const all: Row[] = [];
    for (let page = 1; all.length < LOOKUP_MAX; page += 1) {
      const { items, total } = await listRows(endpoint, { ...params, ...pagingParams(page, LOOKUP_PAGE) });
      all.push(...items);
      if (items.length < LOOKUP_PAGE || all.length >= total) break;
    }
    return all;
  })();
  lookupCache.set(key, { at: Date.now(), rows });
  rows.catch(() => lookupCache.delete(key));
  return rows;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Berkas gagal dibaca.'));
    reader.readAsDataURL(file);
  });
}


/** Unggah lampiran; hasilnya (lampiran, lampiranType, filename, …) digabung ke data yang disimpan. */
export async function uploadLampiran(endpoint: string, file: File, maxMB = 1): Promise<Row> {
  if (file.size > maxMB * 1024 * 1024) throw new Error(`Ukuran berkas melebihi ${maxMB} MB.`);
  const result = unwrap(await adminApi({
    path: `${endpoint}/upload-lampiran`,
    method: 'POST',
    file: { dataUrl: await fileToDataUrl(file), name: file.name, type: file.type, field: 'lampiran' },
  }));
  if (!result.lampiran) throw new Error('Server tidak mengembalikan alamat lampiran.');
  return result;
}

/** Jalankan tugas dengan jumlah bersamaan terbatas agar server tidak kebanjiran. */
export async function runLimited<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  }));
  return results;
}
