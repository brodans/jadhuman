type PegawaiRecord = Record<string, any>;

let databasePromise: Promise<PegawaiRecord[]> | null = null;
let searchListPromise: Promise<ReturnType<typeof toPegawaiSearchList>> | null = null;

const RETRY_DELAYS_MS = [500, 1500, 4000, 10000, 30000];

function resolveRefs(v: any, table: string[]): any {
  if (v == null) return v;
  if (Array.isArray(v)) return v.map(x => resolveRefs(x, table));
  if (typeof v === 'object') {
    if (typeof (v as any).$ === 'number') {
      const s = table[(v as any).$];
      return s !== undefined ? s : v;
    }
    const o: any = {};
    for (const k in v) o[k] = resolveRefs(v[k], table);
    return o;
  }
  return v;
}

function decodeColumnar(data: any): PegawaiRecord[] {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.k) && Array.isArray(data.d)) {
    const keys: string[] = data.k;
    const table: string[] = Array.isArray(data.s) ? data.s : [];
    return data.d.map((row: any[]) => {
      const obj: any = {};
      for (let i = 0; i < keys.length; i++) {
        let v = row[i];
        if (v == null) continue;
        if (table.length) v = resolveRefs(v, table);
        obj[keys[i]] = v;
      }
      return obj;
    });
  }
  return [];
}

export function loadPegawaiDatabase(): Promise<PegawaiRecord[]> {
  if (!databasePromise) {
    databasePromise = (async () => {
      let attempt = 0;
      while (true) {
        let dataPegawai: PegawaiRecord[] | null = null;
        try {
          const res = await fetch('/data/pegawai.json');
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const raw = await res.json();
          dataPegawai = decodeColumnar(raw);
        } catch (error) {
          attempt++;
          if (attempt % RETRY_DELAYS_MS.length === 0) {
            console.warn('[pegawaiData] Data pegawai belum dapat dimuat; mencoba lagi.', error);
          }
          const delay = RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)];
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        if (!Array.isArray(dataPegawai) || dataPegawai.length === 0) {
          throw new Error('Database pegawai kosong atau tidak valid.');
        }
        return dataPegawai;
      }
    })().catch(error => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export function toPegawaiSearchList(records: PegawaiRecord[]) {
  return records
    .map(item => ({
      id: item?.id || item?.id_pegawai || '',
      nip: item?.nip || '',
      nama: item?.nama || '',
      nama_instansi: item?.nama_instansi || item?.unor || item?.nama_unit_kerja || '',
      kode_unor: item?.kode_unor || item?.unor || '',
      jabatan: item?.nama_jabatan || item?.jabatan || '',
      opd: resolveOpdName(item) || item?.nama_instansi || item?.instansi || item?.unor || '',
    }))
    .filter(item => item.id && item.nama);
}

const OPD_NAME_BY_CODE: Record<string, string> = {
  '1.00.00.00.00': 'Sekretariat Daerah',
  '2.00.00.00.00': 'Sekretariat DPRD',
};

function normalizeOpdText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function extractOpdFromName(name: string): string {
  const n = normalizeOpdText(name);
  if (!n) return '';
  // "Dinas Kesehatan (PKM ...)" / "Dinas Pendidikan (SDN ...)" / "(SMPN ...)" / "KORWIL ..."
  const m = n.match(/^(Dinas\s+Kesehatan)\s*\(/i);
  if (m) return 'Dinas Kesehatan';
  const m2 = n.match(/^(Dinas\s+Pendidikan)\b/i);
  if (m2) return 'Dinas Pendidikan';
  if (/^Dinas Pendidikan\b/i.test(n)) return 'Dinas Pendidikan';
  if (/^Dinas Kesehatan\b/i.test(n)) return 'Dinas Kesehatan';
  return n;
}

/**
 * Resolve the top-level OPD grouping name for a pegawai record.
 * This normalizes sub-units (Bagian, PKM, SDN/SMPN/Korwil, etc.) into their parent OPD.
 */
export function resolveOpdName(item: PegawaiRecord | null | undefined): string {
  if (!item) return '';

  const instansi = normalizeOpdText(item.instansi || item.nama_instansi || '');
  const kodeInstansi = normalizeOpdText(item.kode_instansi || '');
  const kodeUnor = normalizeOpdText(item.kode_unor || '');
  const kode = kodeInstansi || kodeUnor;

  // Non-OPD statuses
  if (kode.startsWith('00.')) {
    const n = instansi.toLowerCase();
    if (n.includes('pensiun')) return 'Non-OPD (Pensiun)';
    if (n.includes('meninggal')) return 'Non-OPD (Meninggal)';
    if (n.includes('mutasi')) return 'Non-OPD (Mutasi Keluar)';
    return instansi || 'Non-OPD';
  }

  // Sekretariat Daerah (all Bagian/sub-units)
  if (kode.startsWith('1.')) return 'Sekretariat Daerah';
  // Sekretariat DPRD
  if (kode.startsWith('2.')) return 'Sekretariat DPRD';

  // Pendidikan: Korwil (7.xx), SD (8.xx), SMPN (9.xx with Dinas Pendidikan name)
  if (kode.startsWith('7.') || kode.startsWith('8.')) return 'Dinas Pendidikan';
  if (kode.startsWith('9.')) {
    if (/dinas\s+kesehatan|pkm|puskesmas/i.test(instansi)) return 'Dinas Kesehatan';
    if (/dinas\s+pendidikan|sdn|smpn|korwil|sekolah/i.test(instansi)) return 'Dinas Pendidikan';
    // fallback: strip trailing unit marker like "(PPPK)" to get parent OPD name
    const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (base) return base;
    const byName = extractOpdFromName(instansi);
    if (byName) return byName;
  }

  // General case: use 2-segment parent code (X.YY.00.00.00)
  // Most OPDs are X.YY.00.00.00 (e.g. 5.06.00.00.00 Dinas Kesehatan)
  const parts = kode.split('.');
  if (parts.length >= 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
    const twoSeg = `${parts[0]}.${parts[1]}`;
    const isTopLevel = parts.length >= 5 && parts[2] === '00' && parts[3] === '00' && parts[4] === '00';
    if (isTopLevel) {
      // Normalize known sub-unit naming like "(Non PNS)" on top-level-like names
      const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
      return base || extractOpdFromName(instansi) || instansi;
    }

    // Sub-unit under a Dinas/Badan/Kecamatan (e.g. 5.06.01.00.00)
    // Known 2-segment parents (for cases where unit name is too generic, e.g. "Sekolah")
    const knownParentByTwoSeg: Record<string, string> = {
      '5.09': 'Dinas Pendidikan',
      '5.06': 'Dinas Kesehatan',
    };
    if (knownParentByTwoSeg[twoSeg]) return knownParentByTwoSeg[twoSeg];

    // Strip trailing "(...)" to group sub-units like "Satpol PP (Non PNS)" under parent OPD
    const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (base && base !== instansi) return base;

    const byName = extractOpdFromName(instansi);
    if (byName && byName !== instansi) return byName;
    return base || instansi || '';
  }

  return instansi || '';
}


export function resolveOpdGroupFromCodeName(kode: string | null | undefined, nama: string | null | undefined): string {
  return resolveOpdName({ kode_instansi: kode || '', kode_unor: kode || '', instansi: nama || '', nama_instansi: nama || '' });
}
export function resolveOpdKey(item: PegawaiRecord | null | undefined): string {
  if (!item) return '';
  const kode = normalizeOpdText(item.kode_instansi || item.kode_unor || '');
  if (kode.startsWith('00.')) return 'NON_OPD';
  if (kode.startsWith('1.')) return '1.00.00.00.00';
  if (kode.startsWith('2.')) return '2.00.00.00.00';
  if (kode.startsWith('7.') || kode.startsWith('8.')) return '5.09.00.00.00'; // Dinas Pendidikan
  if (kode.startsWith('9.')) {
    const instansi = normalizeOpdText(item.instansi || item.nama_instansi || '');
    if (/dinas\s+kesehatan|pkm|puskesmas/i.test(instansi)) return '5.06.00.00.00';
    return '5.09.00.00.00';
  }
  const parts = kode.split('.');
  if (parts.length >= 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
    return `${parts[0]}.${parts[1]}.00.00.00`;
  }
  return resolveOpdName(item);
}

export async function loadPegawaiSearchList() {
  if (!searchListPromise) {
    searchListPromise = loadPegawaiDatabase()
      .then(records => {
        const list = toPegawaiSearchList(records);
        if (list.length === 0) {
          throw new Error('Daftar pencarian pegawai kosong atau tidak valid.');
        }
        return list;
      })
      .catch(error => {
        searchListPromise = null;
        throw error;
      });
  }
  return searchListPromise;
}
