/**
 * Pemuat data referensi (/data/*.json) yang dipakai bersama semua menu.
 *
 * - Hasilnya disimpan di memori: pindah menu tidak memuat ulang, dan peek() langsung mengembalikannya.
 * - Koneksi yang macet diputus lalu dicoba lagi, jadi load() tidak pernah menggantung sampai refresh.
 */
export interface StaticData<T> {
  load(): Promise<T>;
  peek(): T | null;
}

/** Putus bila tidak ada data masuk selama ini. Unduhan lambat yang masih berjalan tidak diputus. */
const STALL_TIMEOUT_MS = 12000;
const RETRY_DELAYS_MS = [500, 1500, 4000, 10000];
/** Percobaan kedua memakai salinan lama di browser bila ada; ketiga mengabaikannya (bisa jadi rusak). */
const CACHE_MODES: RequestCache[] = ['default', 'force-cache', 'reload'];

async function fetchJson(url: string, cache: RequestCache): Promise<unknown> {
  const controller = new AbortController();
  let timer = window.setTimeout(() => controller.abort(), STALL_TIMEOUT_MS);
  const keepAlive = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => controller.abort(), STALL_TIMEOUT_MS);
  };
  try {
    const res = await fetch(url, { cache, signal: controller.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    for (;;) {
      keepAlive();
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    return JSON.parse(await new Blob(chunks).text());
  } finally {
    window.clearTimeout(timer);
  }
}

/** Tunggu sebelum mencoba lagi; langsung lanjut saat internet kembali atau tab dibuka lagi. */
function waitForRetry(ms: number): Promise<void> {
  return new Promise(resolve => {
    const finish = () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', finish);
      document.removeEventListener('visibilitychange', onVisible);
      resolve();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') finish(); };
    const timer = window.setTimeout(finish, ms);
    window.addEventListener('online', finish);
    document.addEventListener('visibilitychange', onVisible);
  });
}

/** `decode` harus melempar error bila isinya tidak valid agar dicoba lagi. */
export function createStaticData<T>(url: string, decode: (raw: unknown) => T): StaticData<T> {
  let cached: T | null = null;
  let pending: Promise<T> | null = null;

  const run = async (): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      try {
        cached = decode(await fetchJson(url, CACHE_MODES[attempt % CACHE_MODES.length]));
        return cached;
      } catch (error) {
        console.warn(`[staticData] ${url} belum dapat dimuat; mencoba lagi.`, error);
        await waitForRetry(RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]);
      }
    }
  };

  return {
    peek: () => cached,
    load: () => {
      if (cached) return Promise.resolve(cached);
      return pending ??= run();
    },
  };
}

function resolveRefs(value: any, table: unknown[]): any {
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => resolveRefs(item, table));
  if (typeof value.$ === 'number') return table[value.$] ?? value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveRefs(item, table)]));
}

/** Format ringkas: k = nama kolom, d = baris, s = tabel teks yang dirujuk lewat { $: indeks }. */
export function decodeRows<T = Record<string, any>>(raw: any): T[] {
  let rows: any[] = [];
  if (Array.isArray(raw)) {
    rows = raw;
  } else if (Array.isArray(raw?.k) && Array.isArray(raw?.d)) {
    const keys: string[] = raw.k;
    const table: unknown[] = Array.isArray(raw.s) ? raw.s : [];
    rows = raw.d.map((row: any[]) => {
      const record: Record<string, any> = {};
      keys.forEach((key, index) => {
        if (row[index] != null) record[key] = table.length ? resolveRefs(row[index], table) : row[index];
      });
      return record;
    });
  }
  if (rows.length === 0) throw new Error('Data kosong atau tidak valid.');
  return rows;
}
